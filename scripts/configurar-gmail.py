#!/usr/bin/env python3
"""Conecta o Gmail ao Radar e envia um e-mail de teste."""

import argparse
import getpass
import json
import os
from pathlib import Path
import re
import secrets
import smtplib
import ssl
import subprocess
import sys
import tempfile
from email.message import EmailMessage


PROJECT = Path(__file__).resolve().parents[1]
SMTP_HOST = "smtp.gmail.com"
SMTP_PORT = 465


def update_env(path, settings):
    current = path.read_text().splitlines() if path.exists() else []
    for name, value in settings.items():
        pattern = re.compile(rf"\s*(?:export\s+)?{re.escape(name)}\s*(?:=|$)")
        current = [line for line in current if not pattern.match(line)]
        current.append(f"{name}={value}")
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, prefix=".env.gmail-", delete=False) as file:
        temporary = Path(file.name)
        try:
            file.write("\n".join(current) + "\n")
            file.close()
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)


def test_recipient(default=None):
    hint = f" [{default}]" if default else ""
    recipient = input(f"Destinatário do e-mail de teste{hint}: ").strip() or default
    if not recipient or not re.fullmatch(r"[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+", recipient):
        raise SystemExit("Informe um único endereço de destino válido.")
    return recipient


def setup_google_web():
    pending = PROJECT / ".env.gmail-setup"
    try:
        with os.fdopen(os.open(pending, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as file:
            file.write(secrets.token_hex(32))
    except FileExistsError:
        pass
    key = pending.read_text().strip()
    if not re.fullmatch(r"[a-f0-9]{64}", key):
        raise SystemExit("A chave temporária de configuração é inválida.")
    template = (PROJECT / "scripts/radar-gmail.gs").read_text()
    print("\nCopie apenas o código entre as linhas e cole em https://script.new com o Gmail do Radar.")
    print("── início do código ──")
    print(template.replace("__RADAR_GOOGLE_MAIL_KEY__", key), end="")
    print("── fim do código ──")
    print("No editor, use Deploy > New deployment > Web app. Escolha Execute as: Me e Who has access: Anyone.")
    print("Clique em Deploy, autorize o envio de e-mails e copie a URL que termina em /exec.")
    url = input("URL do web app: ").strip().rstrip("/")
    if not re.fullmatch(r"https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec", url):
        raise SystemExit("Informe a URL do Web app publicada pelo Google que termina em /exec.")
    recipient = test_recipient()
    probe = """
import { googleMailTransport } from './server/google-mail.js'
let input = ''
for await (const chunk of process.stdin) input += chunk
const { url, key, to } = JSON.parse(input)
try {
  await googleMailTransport(url, key).sendMail({
    to, subject: 'Teste de e-mail do Radar de Oportunidades',
    text: 'O Google Apps Script aceitou o envio deste e-mail de teste do Radar.',
  })
} catch (error) {
  console.error(error.responseCode ? error.message : 'O Google não confirmou o teste. Confira a implantação e a caixa de destino.')
  process.exitCode = 1
}
"""
    result = subprocess.run(
        ["node", "--input-type=module", "-e", probe], cwd=PROJECT, text=True,
        input=json.dumps({"url": url, "key": key, "to": recipient}),
    )
    if result.returncode:
        raise SystemExit(result.returncode)
    update_env(PROJECT / ".env", {
        "RADAR_GOOGLE_MAIL_URL": url,
        "RADAR_GOOGLE_MAIL_KEY": key,
    })
    pending.unlink(missing_ok=True)


def setup_smtp():
    sender = input("Endereço Gmail remetente: ").strip().lower()
    if not re.fullmatch(r"[a-z0-9.]+@gmail\.com", sender):
        raise SystemExit("Informe o endereço @gmail.com da conta.")
    password = "".join(getpass.getpass("Senha de app do Google: ").split())
    if not re.fullmatch(r"[A-Za-z0-9]{16}", password):
        raise SystemExit("Informe a senha de app de 16 caracteres gerada pelo Google.")
    recipient = test_recipient(sender)

    message = EmailMessage()
    message["From"] = f"Radar de Oportunidades <{sender}>"
    message["To"] = recipient
    message["Subject"] = "Teste de e-mail do Radar de Oportunidades"
    message.set_content("O Gmail aceitou o envio de um e-mail de teste do Radar de Oportunidades.")
    try:
        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=15, context=ssl.create_default_context()) as smtp:
            smtp.login(sender, password)
            smtp.send_message(message)
    except smtplib.SMTPAuthenticationError:
        raise SystemExit("O Gmail recusou a autenticação. Confira a conta e a senha de app.") from None
    except (smtplib.SMTPException, OSError):
        raise SystemExit("O teste de envio falhou. Confira o destinatário e a conexão com o Gmail.") from None

    update_env(PROJECT / ".env", {
        "RADAR_GOOGLE_MAIL_URL": "",
        "RADAR_GOOGLE_MAIL_KEY": "",
        "RADAR_SMTP_HOST": SMTP_HOST,
        "RADAR_SMTP_PORT": str(SMTP_PORT),
        "RADAR_SMTP_SECURE": "1",
        "RADAR_SMTP_REQUIRE_TLS": "0",
        "RADAR_SMTP_USER": sender,
        "RADAR_SMTP_PASSWORD": password,
        "RADAR_MAIL_FROM": f'"Radar de Oportunidades <{sender}>"',
    })

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--web", action="store_true", help="Usa Google Apps Script no lugar da autenticação SMTP.")
    args = parser.parse_args()
    if not sys.stdin.isatty():
        raise SystemExit("Execute em um terminal interativo.")
    if args.web:
        setup_google_web()
    else:
        setup_smtp()
    print("Teste aceito pelo Google. Confirme o recebimento na caixa de destino.", flush=True)
    subprocess.run(["docker", "compose", "up", "-d", "--wait", "--wait-timeout", "55", "app"], cwd=PROJECT, check=True)


if __name__ == "__main__":
    main()
