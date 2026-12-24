// Bundle into the existing PWA service worker; FCM displays generic notification
// payloads automatically in the background, and handles their HTTPS click link.
import {initializeApp} from "firebase/app";
import {getMessaging} from "firebase/messaging/sw";
self.addEventListener("notificationclick",event=>{
  if(!event.notification.data?.firetrackCenter)return;
  event.stopImmediatePropagation();event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL("/#/obavijesti",self.location.origin).href));
});
const config=__FT_FIREBASE_CONFIG__;
if(config.apiKey&&config.projectId&&config.appId&&config.messagingSenderId){
  // Register the SDK's push event listeners synchronously during worker execution.
  try{getMessaging(initializeApp(config));}catch{/* unsupported browser: app still works */}
}
