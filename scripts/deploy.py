#!/usr/bin/env python3
"""
Deployment Script
Handles deployment to various environments (staging, production)
"""

import argparse
import os
import sys
import subprocess
import logging
from pathlib import Path
from datetime import datetime

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Paths
PROJECT_ROOT = Path(__file__).parent.parent


class Deployer:
    """Handles deployment operations"""
    
    def __init__(self, environment: str, cloud: str = 'local'):
        self.environment = environment
        self.cloud = cloud
        self.timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
    
    def validate_environment(self):
        """Validate environment configuration"""
        valid_envs = ['development', 'staging', 'production']
        if self.environment not in valid_envs:
            raise ValueError(f"Invalid environment. Must be one of: {', '.join(valid_envs)}")
        
        logger.info(f"Deploying to {self.environment} environment")
    
    def run_command(self, command: str, cwd: Path = PROJECT_ROOT) -> bool:
        """Run a shell command"""
        try:
            logger.info(f"Running: {command}")
            result = subprocess.run(
                command,
                shell=True,
                cwd=cwd,
                check=True,
                capture_output=True,
                text=True
            )
            if result.stdout:
                logger.info(result.stdout)
            return True
        except subprocess.CalledProcessError as e:
            logger.error(f"Command failed: {e}")
            if e.stderr:
                logger.error(e.stderr)
            return False
    
    def build_docker_images(self):
        """Build Docker images"""
        logger.info("Building Docker images...")
        
        # Build backend
        if not self.run_command(
            f"docker build -t trading-terminal-backend:{self.environment} -f docker/backend.Dockerfile ."
        ):
            raise Exception("Failed to build backend image")
        
        # Build frontend
        if not self.run_command(
            f"docker build -t trading-terminal-frontend:{self.environment} -f docker/frontend.Dockerfile ."
        ):
            raise Exception("Failed to build frontend image")
        
        logger.info("Docker images built successfully")
    
    def deploy_local(self):
        """Deploy locally using Docker Compose"""
        logger.info("Deploying locally with Docker Compose...")
        
        # Stop existing containers
        self.run_command("docker-compose down")
        
        # Build and start containers
        if not self.run_command("docker-compose up -d --build"):
            raise Exception("Failed to start containers")
        
        logger.info("Local deployment completed")
        logger.info("Backend: http://localhost:3000")
        logger.info("Frontend: http://localhost:80")
    
    def deploy_aws(self, region: str = 'us-east-1'):
        """Deploy to AWS using Terraform"""
        logger.info(f"Deploying to AWS ({region})...")
        
        terraform_dir = PROJECT_ROOT / 'infrastructure'
        
        # Initialize Terraform
        if not self.run_command("terraform init", cwd=terraform_dir):
            raise Exception("Terraform init failed")
        
        # Plan deployment
        var_file = f"environments/{self.environment}.tfvars"
        if not self.run_command(
            f"terraform plan -var-file={var_file} -out=tfplan",
            cwd=terraform_dir
        ):
            raise Exception("Terraform plan failed")
        
        # Apply deployment
        if not self.run_command("terraform apply tfplan", cwd=terraform_dir):
            raise Exception("Terraform apply failed")
        
        logger.info("AWS deployment completed")
    
    def run_database_migrations(self):
        """Run database migrations"""
        logger.info("Running database migrations...")
        
        db_script = PROJECT_ROOT / 'scripts' / 'db_manager.py'
        if not self.run_command(f"python {db_script} migrate"):
            logger.warning("Database migration failed or already up to date")
    
    def health_check(self):
        """Perform health check on deployed services"""
        logger.info("Performing health check...")
        
        import requests
        import time
        
        # Wait for services to start
        time.sleep(10)
        
        try:
            # Check backend
            response = requests.get('http://localhost:3000/health', timeout=5)
            if response.status_code == 200:
                logger.info("✓ Backend health check passed")
            else:
                logger.warning(f"✗ Backend health check failed: {response.status_code}")
            
            # Check frontend
            response = requests.get('http://localhost:80', timeout=5)
            if response.status_code == 200:
                logger.info("✓ Frontend health check passed")
            else:
                logger.warning(f"✗ Frontend health check failed: {response.status_code}")
        
        except Exception as e:
            logger.error(f"Health check failed: {e}")
    
    def rollback(self):
        """Rollback to previous deployment"""
        logger.info("Rolling back deployment...")
        
        if self.cloud == 'aws':
            terraform_dir = PROJECT_ROOT / 'infrastructure'
            self.run_command("terraform destroy -auto-approve", cwd=terraform_dir)
        else:
            self.run_command("docker-compose down")
        
        logger.info("Rollback completed")
    
    def deploy(self):
        """Main deployment workflow"""
        try:
            self.validate_environment()
            
            # Build Docker images
            self.build_docker_images()
            
            # Deploy based on cloud provider
            if self.cloud == 'local':
                self.deploy_local()
            elif self.cloud == 'aws':
                region = os.getenv('AWS_REGION', 'us-east-1')
                self.deploy_aws(region)
            else:
                raise ValueError(f"Unsupported cloud provider: {self.cloud}")
            
            # Run migrations
            self.run_database_migrations()
            
            # Health check
            if self.cloud == 'local':
                self.health_check()
            
            logger.info(f"✓ Deployment to {self.environment} completed successfully!")
        
        except Exception as e:
            logger.error(f"✗ Deployment failed: {e}")
            sys.exit(1)


def main():
    """Main entry point"""
    parser = argparse.ArgumentParser(description='Deployment Tool')
    parser.add_argument(
        '--env',
        choices=['development', 'staging', 'production'],
        default='development',
        help='Target environment'
    )
    parser.add_argument(
        '--cloud',
        choices=['local', 'aws'],
        default='local',
        help='Cloud provider'
    )
    parser.add_argument(
        '--region',
        default='us-east-1',
        help='AWS region (for AWS deployments)'
    )
    parser.add_argument(
        '--rollback',
        action='store_true',
        help='Rollback deployment'
    )
    
    args = parser.parse_args()
    
    # Set AWS region if provided
    if args.region:
        os.environ['AWS_REGION'] = args.region
    
    deployer = Deployer(args.env, args.cloud)
    
    if args.rollback:
        deployer.rollback()
    else:
        deployer.deploy()


if __name__ == '__main__':
    main()
