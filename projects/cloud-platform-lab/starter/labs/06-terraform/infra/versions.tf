terraform {
  required_version = ">= 1.14.0, < 2.0.0"

  required_providers {
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "3.6.0"
    }
  }

  # One state per environment: each environment's configuration is initialised in its own working directory, with
  # the local backend. In a team, use a remote backend with locking and encryption at rest instead (README).
}
