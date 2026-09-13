import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './App.css';
import Landing from './pages/Landing';

function LoginPlaceholder() {
  return (
    <main className="login-placeholder">
      <div className="login-placeholder__card">
        <span className="brand-mark" aria-hidden="true">ϟ</span>
        <p className="eyebrow">SplitIQ</p>
        <h1>Login will be available in the next step</h1>
        <p>We are getting the secure sign-in experience ready for you.</p>
        <a className="button button--primary" href="/">Back to home</a>
      </div>
    </main>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<LoginPlaceholder />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
