# Connect your VPS to CyMalika

CyMalika can give your selected model tools for an existing SSH server. You do not need a Linux virtual machine on your laptop. Your server can be hosted by Hostinger or any provider that offers SSH.

## Add your server

1. Click **VPS & connections** in the sidebar.
2. Give it a familiar name, such as **My Hostinger VPS**.
3. Enter the server address and SSH username supplied by your provider. If you already use an SSH alias on this computer, enter the alias instead; blank username and port fields preserve its SSH configuration.
4. Enter the port if your provider uses a custom one. Optionally enter your remote project folder, such as `/srv/my-project`.
5. If necessary, enter the path to your existing private key file. Leave this blank to use your SSH agent or configured identity. The key itself is never copied into the connection profile or sent to the model.
6. Click **Save connection**, then **Test connection**. A successful test prints the server hostname and actual remote folder with exit code 0. Saving a profile alone does not prove connectivity.
7. Click **Use in chat**. Start with a small request: “Use My Hostinger VPS, inspect the project folder and tell me what is running. Do not change anything yet.”

Connection profiles survive quitting the app. Each profile can be edited, disabled or removed. Removing a profile does not delete anything on the server.

## Access and commands

The model sees the names and IDs of enabled connections. It can use `remote_connections` and, in Build mode with command access, `remote_command`. Commands run as the configured SSH user in the configured remote directory. Normal review shows the target server and command. **Full access** runs commands directly and keeps their output in the chat. The selected model and its provider still determine how well it uses these tools.

Disable a connection to remove its tools from subsequent model calls. Stop cancels the local SSH client; a server job that was deliberately detached may keep running, so verify server state before retrying an interrupted operation.

## If the test fails

- **Host key verification failed:** verify the server's fingerprint with your provider, then establish trust through OpenSSH on this computer. Never ignore a changed fingerprint. This version uses the existing OpenSSH known-hosts setup; it does not silently trust new hosts.
- **Permission denied:** check the SSH username, key path, key permissions and SSH agent. This connection supports key/agent authentication, not password-only or interactive MFA sessions. Unlock passphrase-protected keys in your agent first.
- **Connection refused or timed out:** check the address, port, firewall and that SSH is enabled at the provider.
- **No such file or directory:** check the remote project folder. It must exist on the server.
- **OpenSSH client is not installed:** install your operating system's OpenSSH client. On Windows, it is an Optional Feature; Linux distributions supply it through their package manager. macOS includes it.

A saved connection does not change your AI provider, download a model, create a VPS, deploy your project or guarantee that a production service is ready.

## Other services

For services exposing MCP tools, use **More tools → MCP connections**. Model inference URLs remain under **Settings & models**; they are separate from server connections.

## Connect GitHub for your project

1. Install GitHub CLI from [cli.github.com](https://cli.github.com/) if it is not already installed. Sign in on your computer with `gh auth login`.
2. Open your local project in CyMalika. Keep your existing AI model selected.
3. Open **VPS & connections → MCP connections**.
4. Under **GitHub for this project**, enter `owner/repository` and click **Connect GitHub with existing login**.
5. Wait for **Connected**. CyMalika discovers repository tools from GitHub's official MCP server. The connection is attached to this local project and that repository.
6. Ask: “Use the connected GitHub tool to list this repository's branches, then report the result. Do not change anything.” An empty list can be a successful result for a new repository.

The existing GitHub login must have access to the repository. CyMalika obtains the credential inside its native connection layer; it does not put the token into the chat, model request or saved project profile. This connection does not upload your local source automatically.

After restarting CyMalika, open the saved MCP connection and click **Discover tools** to reconnect it for the new session. Your SSH connection profile and model selection remain saved.

## Check both connections before deploying

Ask your model to list GitHub branches and run a small read-only SSH command such as `hostname; pwd`, then give a final report. A successful connection check establishes tool access, not that a production service has been deployed or validated. If you removed an old server folder, update the SSH profile to an existing working folder before testing.
