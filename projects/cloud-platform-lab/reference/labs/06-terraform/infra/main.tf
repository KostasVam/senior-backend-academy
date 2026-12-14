# The namespace was created by hand before Terraform managed this environment. Adopt it, do not recreate it.
import {
  to = module.web.kubernetes_namespace_v1.this
  id = "sba-terraform-${var.environment}"
}

module "web" {
  source = "./modules/web"

  namespace        = "sba-terraform-${var.environment}"
  environment      = var.environment
  replicas         = var.replicas
  message          = var.message
  service_name     = var.service_name
  data_volume_name = var.data_volume_name
  db_password      = var.db_password
}
