variable "environment" {
  description = "Which environment this state describes."
  type        = string
  validation {
    condition     = contains(["dev", "staging"], var.environment)
    error_message = "environment must be dev or staging."
  }
}

variable "kubeconfig" {
  description = "Path to the lab cluster's own kubeconfig (python lab.py cluster info prints it)."
  type        = string
}

variable "kube_context" {
  description = "The kube context to use. Only the lab cluster is allowed."
  type        = string
  default     = "kind-sba-lab"
  validation {
    condition     = var.kube_context == "kind-sba-lab"
    error_message = "This lab only ever targets the kind-sba-lab context."
  }
}

variable "replicas" {
  description = "Web server replicas."
  type        = number
  validation {
    condition     = var.replicas >= 1 && var.replicas <= 3
    error_message = "replicas must be between 1 and 3 on the lab cluster."
  }
}

variable "message" {
  description = "The page the web server serves (synthetic)."
  type        = string
}

variable "service_name" {
  description = "The Service's name."
  type        = string
  default     = "orders"
}

variable "data_volume_name" {
  description = "The data volume's claim name."
  type        = string
  default     = "orders-data"
}

variable "db_password" {
  description = "A synthetic database password, stored in a Secret. Set it with TF_VAR_db_password, never in a file."
  type        = string
  sensitive   = true
}
