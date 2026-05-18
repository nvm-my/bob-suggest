#!/usr/bin/env python3
"""
Database Management Script
Handles database initialization, migrations, backups, and seeding
"""

import sqlite3
import os
import sys
import argparse
import shutil
from datetime import datetime
from pathlib import Path
import logging

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Paths
PROJECT_ROOT = Path(__file__).parent.parent
DATABASE_DIR = PROJECT_ROOT / 'database'
MIGRATIONS_DIR = DATABASE_DIR / 'migrations'
BACKUPS_DIR = DATABASE_DIR / 'backups'
DB_FILE = DATABASE_DIR / 'trading.db'


class DatabaseManager:
    """Manages database operations"""
    
    def __init__(self, db_path: Path = DB_FILE):
        self.db_path = db_path
        self.ensure_directories()
    
    def ensure_directories(self):
        """Ensure required directories exist"""
        DATABASE_DIR.mkdir(exist_ok=True)
        MIGRATIONS_DIR.mkdir(exist_ok=True)
        BACKUPS_DIR.mkdir(exist_ok=True)
    
    def get_connection(self) -> sqlite3.Connection:
        """Get database connection"""
        return sqlite3.connect(self.db_path)
    
    def init_database(self):
        """Initialize a new database"""
        if self.db_path.exists():
            logger.warning(f"Database already exists at {self.db_path}")
            response = input("Do you want to recreate it? (yes/no): ")
            if response.lower() != 'yes':
                logger.info("Database initialization cancelled")
                return
            
            # Backup existing database
            self.backup_database()
            self.db_path.unlink()
        
        logger.info("Initializing new database...")
        
        # Create database file
        conn = self.get_connection()
        conn.close()
        
        logger.info(f"Database created at {self.db_path}")
        
        # Run migrations
        self.migrate()
    
    def migrate(self):
        """Run all pending migrations"""
        logger.info("Running migrations...")
        
        conn = self.get_connection()
        cursor = conn.cursor()
        
        # Get migration files
        migration_files = sorted(MIGRATIONS_DIR.glob('*.sql'))
        
        if not migration_files:
            logger.warning("No migration files found")
            conn.close()
            return
        
        # Check if migrations table exists
        cursor.execute("""
            SELECT name FROM sqlite_master 
            WHERE type='table' AND name='schema_migrations'
        """)
        
        if not cursor.fetchone():
            # Run migration tracking setup first
            tracking_file = MIGRATIONS_DIR / '000_migration_tracking.sql'
            if tracking_file.exists():
                logger.info(f"Running {tracking_file.name}...")
                with open(tracking_file, 'r') as f:
                    cursor.executescript(f.read())
                conn.commit()
        
        # Get applied migrations
        cursor.execute("SELECT version FROM schema_migrations ORDER BY version")
        applied_versions = {row[0] for row in cursor.fetchall()}
        
        # Run pending migrations
        for migration_file in migration_files:
            # Extract version from filename (e.g., 001_initial_schema.sql -> 1)
            try:
                version = int(migration_file.stem.split('_')[0])
            except (ValueError, IndexError):
                logger.warning(f"Skipping invalid migration file: {migration_file.name}")
                continue
            
            if version in applied_versions:
                logger.info(f"Migration {migration_file.name} already applied, skipping...")
                continue
            
            logger.info(f"Running migration {migration_file.name}...")
            
            try:
                with open(migration_file, 'r') as f:
                    sql_content = f.read()
                    # Remove .read commands as they don't work in executescript
                    sql_content = sql_content.replace('.read ../schema.sql', '')
                    
                    # If this is the initial schema migration, read schema.sql
                    if '001_initial_schema' in migration_file.name:
                        schema_file = DATABASE_DIR / 'schema.sql'
                        if schema_file.exists():
                            with open(schema_file, 'r') as schema_f:
                                schema_content = schema_f.read()
                                cursor.executescript(schema_content)
                    
                    cursor.executescript(sql_content)
                
                conn.commit()
                logger.info(f"Migration {migration_file.name} completed successfully")
            
            except Exception as e:
                logger.error(f"Error running migration {migration_file.name}: {e}")
                conn.rollback()
                raise
        
        conn.close()
        logger.info("All migrations completed successfully")
    
    def seed(self):
        """Seed database with sample data"""
        logger.info("Seeding database with sample data...")
        
        seed_file = MIGRATIONS_DIR / '002_seed_data.sql'
        
        if not seed_file.exists():
            logger.error(f"Seed file not found: {seed_file}")
            return
        
        conn = self.get_connection()
        cursor = conn.cursor()
        
        try:
            with open(seed_file, 'r') as f:
                cursor.executescript(f.read())
            
            conn.commit()
            logger.info("Database seeded successfully")
        
        except Exception as e:
            logger.error(f"Error seeding database: {e}")
            conn.rollback()
            raise
        
        finally:
            conn.close()
    
    def backup_database(self, backup_name: str = None):
        """Create a backup of the database"""
        if not self.db_path.exists():
            logger.error("Database does not exist, cannot backup")
            return
        
        if backup_name is None:
            timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
            backup_name = f"trading_backup_{timestamp}.db"
        
        backup_path = BACKUPS_DIR / backup_name
        
        logger.info(f"Creating backup: {backup_path}")
        shutil.copy2(self.db_path, backup_path)
        logger.info(f"Backup created successfully: {backup_path}")
        
        return backup_path
    
    def restore_database(self, backup_file: str):
        """Restore database from backup"""
        backup_path = Path(backup_file)
        
        if not backup_path.exists():
            # Try in backups directory
            backup_path = BACKUPS_DIR / backup_file
            if not backup_path.exists():
                logger.error(f"Backup file not found: {backup_file}")
                return
        
        logger.info(f"Restoring database from {backup_path}")
        
        # Backup current database first
        if self.db_path.exists():
            self.backup_database(f"pre_restore_{datetime.now().strftime('%Y%m%d_%H%M%S')}.db")
        
        shutil.copy2(backup_path, self.db_path)
        logger.info("Database restored successfully")
    
    def list_backups(self):
        """List all available backups"""
        backups = sorted(BACKUPS_DIR.glob('*.db'), key=os.path.getmtime, reverse=True)
        
        if not backups:
            logger.info("No backups found")
            return
        
        logger.info("Available backups:")
        for backup in backups:
            size = backup.stat().st_size / 1024  # KB
            mtime = datetime.fromtimestamp(backup.stat().st_mtime)
            logger.info(f"  - {backup.name} ({size:.2f} KB, {mtime.strftime('%Y-%m-%d %H:%M:%S')})")
    
    def reset_database(self):
        """Reset database to initial state"""
        logger.warning("This will delete all data and recreate the database!")
        response = input("Are you sure? (yes/no): ")
        
        if response.lower() != 'yes':
            logger.info("Reset cancelled")
            return
        
        self.init_database()
        logger.info("Database reset completed")
    
    def get_stats(self):
        """Get database statistics"""
        if not self.db_path.exists():
            logger.error("Database does not exist")
            return
        
        conn = self.get_connection()
        cursor = conn.cursor()
        
        logger.info("Database Statistics:")
        logger.info(f"  Database file: {self.db_path}")
        logger.info(f"  Size: {self.db_path.stat().st_size / 1024:.2f} KB")
        
        # Get table counts
        cursor.execute("""
            SELECT name FROM sqlite_master 
            WHERE type='table' AND name NOT LIKE 'sqlite_%'
            ORDER BY name
        """)
        
        tables = cursor.fetchall()
        logger.info(f"  Tables: {len(tables)}")
        
        for table in tables:
            table_name = table[0]
            cursor.execute(f"SELECT COUNT(*) FROM {table_name}")
            count = cursor.fetchone()[0]
            logger.info(f"    - {table_name}: {count} rows")
        
        conn.close()


def main():
    """Main entry point"""
    parser = argparse.ArgumentParser(description='Database Management Tool')
    parser.add_argument('command', choices=[
        'init', 'migrate', 'seed', 'backup', 'restore', 
        'list-backups', 'reset', 'stats'
    ], help='Command to execute')
    parser.add_argument('--file', help='Backup file for restore command')
    parser.add_argument('--db', default=str(DB_FILE), help='Database file path')
    
    args = parser.parse_args()
    
    db_manager = DatabaseManager(Path(args.db))
    
    try:
        if args.command == 'init':
            db_manager.init_database()
        
        elif args.command == 'migrate':
            db_manager.migrate()
        
        elif args.command == 'seed':
            db_manager.seed()
        
        elif args.command == 'backup':
            db_manager.backup_database()
        
        elif args.command == 'restore':
            if not args.file:
                logger.error("--file argument required for restore command")
                sys.exit(1)
            db_manager.restore_database(args.file)
        
        elif args.command == 'list-backups':
            db_manager.list_backups()
        
        elif args.command == 'reset':
            db_manager.reset_database()
        
        elif args.command == 'stats':
            db_manager.get_stats()
    
    except Exception as e:
        logger.error(f"Command failed: {e}")
        sys.exit(1)


if __name__ == '__main__':
    main()
