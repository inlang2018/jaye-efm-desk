import {openSecret} from "./media-access.mjs";

const encode = value => btoa(Array.from(new TextEncoder().encode(value), c => String.fromCharCode(c)).join(""));
const address = value => /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value || "");

export async function sendGmail(connect, config, key, mail) {
  const sender = config.mailSender;
  if (!address(sender) || !address(mail.to)) throw Error("address");
  const password = await openSecret(config.mailBox,"desk-settings","gmail",key);
  const socket = connect({hostname:"smtp.gmail.com",port:465},{secureTransport:"on"});
  const reader=socket.readable.getReader(), writer=socket.writable.getWriter();
  const timer=setTimeout(()=>{void socket.close().catch(()=>{});},8000);
  let buffer="";
  async function reply(code) {
    for (;;) {
      let boundary;
      while ((boundary=buffer.indexOf("\r\n"))>=0) {
        const line=buffer.slice(0,boundary);buffer=buffer.slice(boundary+2);
        if(!line.startsWith(String(code))) throw Error("SMTP rejected");
        if(line[3]===" ") return;
      }
      const part=await reader.read();
      if(part.done||buffer.length>16384)throw Error("SMTP connection");
      buffer+=new TextDecoder().decode(part.value);
    }
  }
  const command=async (line,code)=>{await writer.write(new TextEncoder().encode(line+"\r\n"));await reply(code);};
  try {
    await reply(220);await command("EHLO efmdesk.local",250);
    await command("AUTH PLAIN "+encode("\0"+sender+"\0"+password),235);
    await command("MAIL FROM:<"+sender+">",250);await command("RCPT TO:<"+mail.to+">",250);await command("DATA",354);
    const body=encode(mail.text).match(/.{1,76}/g).join("\r\n");
    await command(["From: EFM DESK <"+sender+">","To: "+mail.to,"Date: "+new Date().toUTCString(),
      "Subject: =?UTF-8?B?"+encode(mail.subject)+"?=","MIME-Version: 1.0","Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64","",""+body,"."].join("\r\n"),250);
  } finally {clearTimeout(timer);reader.releaseLock();writer.releaseLock();await socket.close().catch(()=>{});}
}
