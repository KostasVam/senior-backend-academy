variable "namespace" {
  type = string
  validation {
    condition     = can(regex("^sba-terraform-[a-z]+$", var.namespace))
    error_message = "Lab namespaces are named sba-terraform-<environment>."
  }
}

variable "environment" {
  type = string
}

variable "replicas" {
  type = number
}

variable "message" {
  type = string
}

variable "service_name" {
  type = string
}

variable "data_volume_name" {
  type = string
}

variable "db_password" {
  type      = string
  sensitive = true
}
