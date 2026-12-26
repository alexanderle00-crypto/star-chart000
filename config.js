/* Accounts and shared charts need a free Firebase project. SETUP.md explains how to make one.
   Paste its settings below. They are meant to be public: firestore.rules is what protects people's charts.
   While this is null, sign-in and sharing stay hidden and everything else works as normal.

   window.STAR_CHART_CLOUD = {
     apiKey: '...', authDomain: '...', projectId: '...', appId: '...'
   };
*/
window.STAR_CHART_CLOUD = null;
document.documentElement.classList.toggle('cloud', !!window.STAR_CHART_CLOUD);
