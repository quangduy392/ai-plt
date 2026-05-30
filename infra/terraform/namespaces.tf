# Kubernetes namespaces for platform and per-org isolation

resource "kubernetes_namespace" "ai_platform" {
  metadata {
    name = "ai-platform"
    labels = {
      "istio-injection" = "enabled"
      "environment"     = var.environment
    }
  }
}

resource "kubernetes_namespace" "ai_platform_dev" {
  metadata {
    name = "ai-platform-dev"
    labels = {
      "istio-injection" = "enabled"
      "environment"     = "development"
    }
  }
}

resource "kubernetes_namespace" "monitoring" {
  metadata {
    name = "monitoring"
    labels = {
      "purpose" = "observability"
    }
  }
}

resource "kubernetes_namespace" "ingress_nginx" {
  metadata {
    name = "ingress-nginx"
    labels = {
      "kubernetes.io/metadata.name" = "ingress-nginx"
    }
  }
}

# Per-organization tenant namespaces
resource "kubernetes_namespace" "org_tenants" {
  for_each = toset([
    "org-demo",
    "org-tekverse-telecom",
    "org-tekverse-media",
  ])

  metadata {
    name = each.value
    labels = {
      "istio-injection"   = "enabled"
      "tenant"            = each.value
      "platform-managed"  = "true"
    }
  }
}

# Resource quotas per tenant namespace
resource "kubernetes_resource_quota" "tenant_quota" {
  for_each = kubernetes_namespace.org_tenants

  metadata {
    name      = "tenant-quota"
    namespace = each.value.metadata[0].name
  }

  spec {
    hard = {
      "requests.cpu"            = "20"
      "requests.memory"         = "80Gi"
      "limits.cpu"              = "40"
      "limits.memory"           = "160Gi"
      "nvidia.com/gpu"          = "2"
      "pods"                    = "50"
      "services"                = "20"
      "persistentvolumeclaims"  = "20"
    }
  }
}
