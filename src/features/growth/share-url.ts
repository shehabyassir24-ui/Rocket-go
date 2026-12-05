/** A wa.me link that opens WhatsApp with the message ready to send to anyone. Pure: safe on the server and the client. */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
