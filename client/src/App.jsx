import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import ProtectedRoute from './components/ProtectedRoute';
import Navbar from './components/Navbar';
import BottomNav from './components/BottomNav';

import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import PetDetail from './pages/PetDetail';
import PostPet from './pages/PostPet';
import Profile from './pages/Profile';
import Chat from './pages/Chat';
import Chats from './pages/Chats';
import ForgotPassword from './pages/ForgotPassword';
import AdminReview from './pages/AdminReview';
import Help from './pages/Help';
import Swipe from './pages/Swipe';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="container-page py-24 text-center">
        <p className="text-6xl">🐾</p>
        <h1 className="mt-4 text-2xl font-extrabold">Page not found</h1>
        <p className="mt-2 text-gray-500">This page wandered off. Let's get you back.</p>
        <Link to="/" className="btn-primary mt-6">Back to home</Link>
      </main>
    </div>
  );
}

const protect = (element) => <ProtectedRoute>{element}</ProtectedRoute>;

export default function App() {
  return (
    <Router>
      <ScrollToTop />
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/pet/:id" element={<PetDetail />} />
            <Route path="/help" element={<Help />} />
            <Route path="/swipe" element={<Swipe />} />
            <Route path="/sell" element={protect(<PostPet />)} />
            <Route path="/edit/:id" element={protect(<PostPet />)} />
            <Route path="/profile" element={protect(<Profile />)} />
            <Route path="/chats" element={protect(<Chats />)} />
            <Route path="/chat/:petId/:otherUserId" element={protect(<Chat />)} />
            <Route path="/admin" element={<ProtectedRoute adminOnly><AdminReview /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          <BottomNav />
        </ToastProvider>
      </AuthProvider>
    </Router>
  );
}
