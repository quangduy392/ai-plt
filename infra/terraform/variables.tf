variable "kubeconfig_path" {
  type    = string
  default = "~/.kube/config"
}

variable "kube_context" {
  type    = string
  default = "tekverse-prod"
}

variable "registry_url" {
  type    = string
  default = "registry.tekverse.ai"
}

variable "environment" {
  type    = string
  default = "production"
}

variable "gpu_node_count_training" {
  type        = number
  default     = 4
  description = "Number of A100 training nodes"
}

variable "gpu_node_count_inference" {
  type        = number
  default     = 6
  description = "Number of inference GPU nodes"
}
