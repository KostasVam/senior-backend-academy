output "namespace" {
  value = module.web.namespace
}

output "service_url" {
  description = "The Service's address inside the cluster."
  value       = module.web.service_url
}
