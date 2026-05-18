environment           = "staging"
aws_region           = "us-east-1"
availability_zones   = ["us-east-1a", "us-east-1b"]

backend_image        = "your-dockerhub-username/trading-terminal-backend"
image_tag            = "latest"

backend_cpu          = "256"
backend_memory       = "512"
backend_desired_count = 2

# Set this via environment variable or AWS Secrets Manager
# jwt_secret = "your-staging-jwt-secret"
