# Turning on accounts and shared charts

This needs a free Firebase project (made by Google). No card is needed on the free Spark plan.

1. **Make the project.** Go to https://console.firebase.google.com, press **Create a project**, and name it `star-chart`. Turn Google Analytics off, because the privacy page says there is no tracking.
2. **Turn on sign-in.** Open **Authentication**, press **Get started**, and turn on **Email/Password** and **Google**.
3. **Allow the website.** In Authentication, open **Settings**, then **Authorized domains**, and add the site's address, such as `alexanderle00-crypto.github.io`. Add the Netlify address too if you use one.
4. **Make the database.** Open **Firestore Database**, press **Create database**, and choose **production mode**.
5. **Add the security rules.** In Firestore, open **Rules**, replace everything there with the contents of `firestore.rules`, and press **Publish**. Don't skip this: these rules keep strangers out of people's charts.
6. **Get the settings.** Open **Project settings**, press the web icon (`</>`) under Your apps, and register an app. Copy the `firebaseConfig` it shows into `config.js`.

The values in `firebaseConfig` are meant to be public. Never put a **service account key** or private key in this repository.
