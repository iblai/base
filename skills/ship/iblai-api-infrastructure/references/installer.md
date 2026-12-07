# The platform installer

Self-hosted ibl.ai deployments are provisioned with an installer the ibl.ai team
provides to licensed customers. It creates the cloud infrastructure on your own AWS
or GCP account, or configures a server you already operate, and then installs and
configures the platform on it.

- **Getting it:** the installer, the platform images and the platform codebase come
  with a license. Contact [ibl.ai/contact](https://ibl.ai/contact); the team sets it
  up and works through the deployment with you.
- **Who it is for:** platform engineers doing self-hosted or sovereign deployments.
- **What you bring:** a cloud account or a server, a domain, and SSH access to the
  target machine.

The installer's own documentation ships with it.

## Related

- [`aws-architecture.md`](aws-architecture.md): the single- and multi-server topology
  of a self-hosted deployment.
- [`ami-pipeline.md`](ami-pipeline.md): the AMI launch pipeline used for staging.
