// Runs in the background on Android (@capacitor/background-runner), even when the app is not opened for months.
// It only tells the server "this phone still has the app": the year of reminder alarms is already on the phone, and if
// these check-ins stop (uninstall, force-stop, cleared data), the server emails the reminders instead.
// Ships inside the APK: changing this file needs a new APK.

addEventListener("heartbeat", (resolve) => {
  const token = CapacitorKV.get("token");
  const url = CapacitorKV.get("url");
  if (!token || !token.value || !url || !url.value) return resolve();
  fetch(url.value + "/api/phone/heartbeat", { method: "POST", headers: { Authorization: "Bearer " + token.value } })
    .then(() => resolve(), () => resolve()); // offline: the next run tries again
});

// From the app: store the check-in token after each sync, or forget it on logout ({ token: null }).
addEventListener("setToken", (resolve, _reject, args) => {
  if (args && args.token) {
    CapacitorKV.set("token", args.token);
    CapacitorKV.set("url", args.url);
  } else {
    CapacitorKV.remove("token");
  }
  resolve();
});
