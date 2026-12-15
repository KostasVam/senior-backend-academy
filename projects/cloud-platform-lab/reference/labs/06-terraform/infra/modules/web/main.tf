locals {
  labels = {
    "app.kubernetes.io/name"     = "orders-web"
    "app.kubernetes.io/instance" = var.environment
  }
  busybox = "busybox:1.37@sha256:a7dbc319b1438115a207e11930dc4bb3e643dcb3ec0bdd694bb36cd8fad289ec"
}

resource "kubernetes_namespace_v1" "this" {
  metadata {
    name = var.namespace
    labels = {
      "academy.lab" = "terraform"
      "environment" = var.environment
    }
  }
}

resource "kubernetes_config_map_v1" "site" {
  metadata {
    name = "orders-site"
    # A reference, not the namespace's name as a string: Terraform orders creation by references, so the namespace
    # exists before anything is created in it, and is deleted only after everything in it.
    namespace = kubernetes_namespace_v1.this.metadata[0].name
  }
  data = {
    "index.html" = var.message
  }
}

resource "kubernetes_secret_v1" "db" {
  metadata {
    name      = "orders-db"
    namespace = kubernetes_namespace_v1.this.metadata[0].name
  }
  data = {
    password = var.db_password
  }
}

resource "kubernetes_persistent_volume_claim_v1" "data" {
  metadata {
    name      = var.data_volume_name
    namespace = kubernetes_namespace_v1.this.metadata[0].name
  }
  spec {
    access_modes = ["ReadWriteOnce"]
    resources {
      requests = {
        storage = "64Mi"
      }
    }
  }
  # The claim binds when its first Pod is scheduled (the cluster's storage class waits for a consumer).
  wait_until_bound = false

  # Replacing this claim deletes its data. Any plan that would destroy it fails instead.
  lifecycle {
    prevent_destroy = true
  }
}

resource "kubernetes_deployment_v1" "web" {
  metadata {
    name      = "orders-web"
    namespace = kubernetes_namespace_v1.this.metadata[0].name
    labels    = local.labels
  }
  spec {
    replicas = var.replicas
    selector {
      match_labels = local.labels
    }
    template {
      metadata {
        labels = local.labels
        annotations = {
          # A changed page changes this annotation, so the Pods roll; a mounted ConfigMap alone would not restart them.
          "checksum/site" = sha256(var.message)
        }
      }
      spec {
        security_context {
          run_as_non_root = true
          run_as_user     = 10001
          fs_group        = 10001
        }
        container {
          name    = "web"
          image   = local.busybox
          command = ["httpd", "-f", "-p", "8080", "-h", "/www"]
          port {
            name           = "http"
            container_port = 8080
          }
          readiness_probe {
            http_get {
              path = "/index.html"
              port = "http"
            }
            period_seconds = 3
          }
          resources {
            requests = {
              cpu    = "10m"
              memory = "16Mi"
            }
            limits = {
              memory = "32Mi"
            }
          }
          volume_mount {
            name       = "site"
            mount_path = "/www"
            read_only  = true
          }
          volume_mount {
            name       = "data"
            mount_path = "/data"
          }
        }
        volume {
          name = "site"
          config_map {
            name = kubernetes_config_map_v1.site.metadata[0].name
          }
        }
        volume {
          name = "data"
          persistent_volume_claim {
            claim_name = kubernetes_persistent_volume_claim_v1.data.metadata[0].name
          }
        }
      }
    }
  }
}

resource "kubernetes_service_v1" "web" {
  metadata {
    name      = var.service_name
    namespace = kubernetes_namespace_v1.this.metadata[0].name
  }
  spec {
    selector = local.labels
    port {
      port        = 80
      target_port = "http"
    }
  }
}
