# =============================================================================
# 出力定義
# =============================================================================

output "app_url" {
  description = "Application URL"
  value       = "http://${aws_eip.app.public_ip}"
}

output "api_url" {
  description = "Backend API URL"
  value       = "http://${aws_eip.app.public_ip}:8080"
}

output "ssh_command" {
  description = "SSH command to connect to the instance"
  value       = "ssh -i ${path.module}/keys/${var.project_name}-key.pem ec2-user@${aws_eip.app.public_ip}"
}

output "public_ip" {
  description = "Public IP address"
  value       = aws_eip.app.public_ip
}

output "instance_id" {
  description = "EC2 Instance ID"
  value       = aws_instance.app.id
}

output "private_key_path" {
  description = "Path to private key file"
  value       = local_file.private_key.filename
}
