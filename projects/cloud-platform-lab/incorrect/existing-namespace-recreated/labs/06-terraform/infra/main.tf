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
