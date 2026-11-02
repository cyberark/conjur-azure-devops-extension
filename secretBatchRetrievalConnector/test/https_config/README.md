The TLS certificate and private key used by the `conjur-server` nginx proxy in
`docker-compose.oss.yml` are **not committed** to this repo.

`bin/test oss` generates a throwaway root CA → intermediate CA → server
certificate (SAN `conjur-server`) and private key on every run (see
`generateTlsFixtures` in `bin/test`) into `generated/`, which is gitignored:

- `generated/ca.crt` — intermediate + root chain, passed to the task as
  `CONJUR_SSL_CERTIFICATE` (the task requires a chain of at least two certs)
- `generated/conjur-fullchain.crt` — server cert + intermediate, served by nginx
- `generated/conjur.key` — server private key
