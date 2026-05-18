environment           = "production"
aws_region           = "us-east-1"
availability_zones   = ["us-east-1a", "us-east-1b", "us-east-1c"]

backend_image        = "your-dockerhub-username/trading-terminal-backend"
image_tag            = "latest"

backend_cpu          = "512"
backend_memory       = "1024"
backend_desired_count = 3

# Set this via environment variable or AWS Secrets Manager
# jwt_secret = "your-production-jwt-secret"
