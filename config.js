/* Settings for accounts and shared charts (Firebase). These are meant to be public:
   firestore.rules is what protects people's charts. Set this to null to hide sign-in and sharing. */
window.STAR_CHART_CLOUD = {
  apiKey: 'AIzaSyBVjYmPNd9OqWcB1KJt-DWjlS1ayYe4zVw',
  authDomain: 'star-chart-49ea6.firebaseapp.com',
  projectId: 'star-chart-49ea6',
  messagingSenderId: '189229780030',
  appId: '1:189229780030:web:6124196252d3524d72d56f'
};
document.documentElement.classList.toggle('cloud', !!window.STAR_CHART_CLOUD);
