// 웹 앱 연결 값. 비밀번호가 아니며, 접근은 firestore.rules로 막는다.
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDgyYfMWYIrP6Ml852kYrCbso8qC_QllyU",
  authDomain: "family-trip-29cf6.firebaseapp.com",
  projectId: "family-trip-29cf6",
  storageBucket: "family-trip-29cf6.firebasestorage.app",
  messagingSenderId: "380558327763",
  appId: "1:380558327763:web:3772fdbe80225b2249b926"
};
// 카카오맵 JavaScript 키: 공개돼도 되는 값이고, 등록한 주소(dobbi52.github.io)에서만 쓸 수 있다.
window.KAKAO_KEY = '5059f71fdb5bd2de451f998c7054e8f1';
// 여행별 공유 단추를 켠다. firestore.rules의 shares, tickets 규칙이 올라가 있어야 한다.
window.SHARE_ON = true;
