module "eks" {
source = "terraform-aws-modules/eks/aws"
cluster_name = "chatbot-cluster"
cluster_version = "1.29"
}