# Records docs/terminal.mp4 from one live run: vhs docs/demo.tape
# Uses the real API (1 token exchange + about 7 MCP calls). Needs a filled-in .env. No value is ever printed.
Output docs/terminal.mp4
Set Shell bash
Set Width 1280
Set Height 720
Set FontSize 20
Set Theme "TokyoNight"
Set WindowBar ColorfulRight
Set Padding 20
Set TypingSpeed 25ms

Hide
Type "export PS1='[andrei]> ' && clear" Enter
Show

Type "# THREAT: a rogue MCP client holds a stolen agent key. What can it reach?" Enter
Sleep 1s
Type "# DEFENSE: 1Claw scopes the agent token to llm/**, server side." Enter
Sleep 1s
Type "npm run -s probe" Enter
Wait@60s
Sleep 8s

Type "# RESULT: metadata of one secret. Every other path is refused, writes too." Enter
Sleep 4s
