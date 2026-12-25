/* Where the Duo pairing service lives. Empty until the owner has created it (plan step D2b).
   While it is empty, the connection test page explains that Duo is not set up, and nothing is sent. */
window.DOODLE_DUO = {
  service: '',
  // asked only for "what is my address": it learns the tablet's network address and nothing else
  stun: ['stun:stun.cloudflare.com:3478'],
};
