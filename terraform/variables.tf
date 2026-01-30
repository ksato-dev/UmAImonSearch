# =============================================================================
# 変数定義
# =============================================================================

# AWS認証情報
variable "aws_access_key" {
  description = "AWS Access Key ID"
  type        = string
  sensitive   = true
}

variable "aws_secret_key" {
  description = "AWS Secret Access Key"
  type        = string
  sensitive   = true
}

variable "aws_region" {
  description = "AWS Region"
  type        = string
  default     = "ap-northeast-1"
}

# プロジェクト設定
variable "project_name" {
  description = "Project name for resource naming"
  type        = string
  default     = "umamonearch"
}

variable "instance_type" {
  description = "EC2 instance type"
  type        = string
  default     = "t3.micro"
}

# APIキー
variable "google_places_api_key" {
  description = "Google Places API Key"
  type        = string
  sensitive   = true
}

variable "gemini_api_key" {
  description = "Gemini API Key"
  type        = string
  sensitive   = true
}

variable "youtube_api_key" {
  description = "YouTube Data API Key (optional)"
  type        = string
  default     = ""
  sensitive   = true
}
