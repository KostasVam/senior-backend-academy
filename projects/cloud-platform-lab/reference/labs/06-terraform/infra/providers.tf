# Only the lab's kind cluster: the context is checked by validation in variables.tf, and the kubeconfig is the
# lab's own file, never ~/.kube/config.
provider "kubernetes" {
  config_path    = var.kubeconfig
  config_context = var.kube_context
}
