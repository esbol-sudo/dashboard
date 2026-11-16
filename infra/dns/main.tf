# DNS for the homelab: app.kenessary.com -> the laptop's Tailscale IP, plus an IAM user
# that Caddy uses for the ACME DNS-01 challenge. It may only write the one
# _acme-challenge TXT record, nothing else in the zone.
#
#   cd infra/dns && export AWS_PROFILE=personal
#   terraform init && terraform apply -var tailscale_ip=$(ssh lifeos tailscale ip -4)

terraform {
  required_version = ">= 1.10" # S3 native state locking (use_lockfile)

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.72"
    }
  }

  backend "s3" {
    bucket       = "kenessary-terraform"
    key          = "lifeos/dns/terraform.tfstate"
    region       = "eu-central-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = "us-east-1" # Route53 / IAM are global; region only satisfies the provider

  default_tags {
    tags = {
      Project   = "lifeos"
      ManagedBy = "terraform"
    }
  }
}

variable "domain" {
  description = "Existing Route53 hosted zone"
  type        = string
  default     = "kenessary.com"
}

variable "subdomain" {
  description = "App host: <subdomain>.<domain>"
  type        = string
  default     = "app"
}

variable "tailscale_ip" {
  description = "Laptop's Tailscale IPv4 (100.64.0.0/10): `tailscale ip -4` on the laptop"
  type        = string

  validation {
    condition     = can(cidrhost("${var.tailscale_ip}/32", 0)) && startswith(var.tailscale_ip, "100.")
    error_message = "Expected the laptop's Tailscale IPv4 (100.x.y.z)."
  }
}

locals {
  fqdn = "${var.subdomain}.${var.domain}"
}

data "aws_route53_zone" "main" {
  name         = var.domain
  private_zone = false
}

# Public record with a private (CGNAT) address: it only routes for Tailscale clients.
resource "aws_route53_record" "app" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = local.fqdn
  type    = "A"
  ttl     = 300
  records = [var.tailscale_ip]
}

resource "aws_iam_user" "acme" {
  name = "lifeos-caddy-acme"
  path = "/lifeos/"
}

data "aws_iam_policy_document" "acme" {
  statement {
    sid       = "FindZone"
    actions   = ["route53:ListHostedZones", "route53:ListHostedZonesByName"]
    resources = ["*"]
  }
  statement {
    sid       = "ReadZone"
    actions   = ["route53:ListResourceRecordSets"]
    resources = [data.aws_route53_zone.main.arn]
  }
  statement {
    sid       = "PollChange"
    actions   = ["route53:GetChange"]
    resources = ["arn:aws:route53:::change/*"]
  }
  statement {
    sid       = "OnlyThisChallengeRecord"
    actions   = ["route53:ChangeResourceRecordSets"]
    resources = [data.aws_route53_zone.main.arn]
    condition {
      test     = "ForAllValues:StringEquals"
      variable = "route53:ChangeResourceRecordSetsRecordTypes"
      values   = ["TXT"]
    }
    condition {
      test     = "ForAllValues:StringEquals"
      variable = "route53:ChangeResourceRecordSetsNormalizedRecordNames"
      values   = ["_acme-challenge.${local.fqdn}"]
    }
  }
}

resource "aws_iam_user_policy" "acme" {
  name   = "lifeos-caddy-acme-dns01"
  user   = aws_iam_user.acme.name
  policy = data.aws_iam_policy_document.acme.json
}

# The secret lands in Terraform state (encrypted, private bucket).
# Rotate: terraform apply -replace=aws_iam_access_key.acme, then update .env on the laptop.
resource "aws_iam_access_key" "acme" {
  user = aws_iam_user.acme.name
}

output "url" {
  value = "https://${local.fqdn}"
}

output "caddy_env" {
  description = "Append to /opt/lifeos/.env on the laptop: terraform output -raw caddy_env"
  sensitive   = true
  value       = <<-EOT
    SITE_ADDRESS=${local.fqdn}
    ROUTE53_ZONE_ID=${data.aws_route53_zone.main.zone_id}
    CADDY_AWS_ACCESS_KEY_ID=${aws_iam_access_key.acme.id}
    CADDY_AWS_SECRET_ACCESS_KEY=${aws_iam_access_key.acme.secret}
  EOT
}
