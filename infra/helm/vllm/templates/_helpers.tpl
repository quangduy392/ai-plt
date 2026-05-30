{{- define "vllm.fullname" -}}
{{- printf "%s-vllm" .Release.Name | trunc 63 | trimSuffix "-" }}
{{- end }}
