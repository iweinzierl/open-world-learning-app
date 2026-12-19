#!/bin/sh
# Erzeugt eine Kubeconfig für GitHub Actions, die nur im Namespace blumental ausrollen darf (Issue #14).
# Auf dem VPS ausführen, nachdem deploy/einmalig/deployer.yaml angewendet ist:
#   sh deploy/einmalig/erzeuge-kubeconfig.sh https://<öffentliche-adresse-des-vps>:6443 > kubeconfig-deployer
# Inhalt dann im Repo unter Settings > Secrets and variables > Actions als KUBECONFIG hinterlegen
# und die Datei löschen.
set -eu
SERVER="${1:?Aufruf: erzeuge-kubeconfig.sh https://<adresse>:6443}"
NS=blumental
TOKEN=$(kubectl -n "$NS" get secret deployer-token -o jsonpath='{.data.token}' | base64 -d)
CA=$(kubectl -n "$NS" get secret deployer-token -o jsonpath='{.data.ca\.crt}')
cat <<KUBECONFIG
apiVersion: v1
kind: Config
clusters:
  - name: vps
    cluster:
      server: $SERVER
      certificate-authority-data: $CA
users:
  - name: deployer
    user:
      token: $TOKEN
contexts:
  - name: blumental
    context:
      cluster: vps
      namespace: $NS
      user: deployer
current-context: blumental
KUBECONFIG
