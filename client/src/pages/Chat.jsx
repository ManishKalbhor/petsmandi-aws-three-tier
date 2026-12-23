import { useContext, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import axios from 'axios';
import { Send } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import BackButton from '../components/BackButton';
import { PLACEHOLDER_IMAGE, formatPrice, isSold } from '../lib/format';

const timeOf = (date) =>
  date ? new Date(date).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';

export default function Chat() {
  const { petId, otherUserId } = useParams();
  const { user, token } = useContext(AuthContext);
  const socketRef = useRef(null);
  const bottomRef = useRef(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [pet, setPet] = useState(null);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [otherUserName, setOtherUserName] = useState('');

  useEffect(() => {
    if (!token) return undefined;

    axios.get(`/api/chat/${petId}/${otherUserId}`).then((res) => setMessages(res.data)).catch(() => {});
    axios.get(`/api/pets/${petId}`).then((res) => setPet(res.data)).catch(() => {});
    axios.get('/api/chat/conversations')
      .then((res) => {
        const match = res.data.find((c) => c.petId === String(petId) && c.otherUserId === String(otherUserId));
        if (match) setOtherUserName(match.otherUserName);
      })
      .catch(() => {});

    // Same-origin connection: works through Vite's proxy in dev and Nginx in production.
    const socket = io({ auth: { token } });
    socketRef.current = socket;

    socket.on('connect', () => { setConnected(true); setError(''); });
    socket.on('disconnect', () => setConnected(false));

    // The server delivers every message for this user; keep only this conversation.
    socket.on('receive_message', (msg) => {
      const other = String(otherUserId);
      const inThisConversation =
        String(msg.pet) === String(petId) &&
        (String(msg.sender) === other || String(msg.receiver) === other);
      if (!inThisConversation) return;
      setMessages((prev) => (prev.some((m) => m._id && m._id === msg._id) ? prev : [...prev, msg]));
    });
    socket.on('chat_error', (payload) => setError(payload?.message || 'Unable to send your message.'));
    socket.on('connect_error', () => setError('Unable to connect to chat. Retrying...'));

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [petId, otherUserId, token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const sendMessage = (event) => {
    event.preventDefault();
    const content = text.trim();
    if (!content) return;
    setError('');
    socketRef.current?.emit('send_message', { receiver: otherUserId, pet: petId, content });
    setText('');
  };

  const isOwner = pet && String(pet.owner?._id) === String(user?.id);
  const otherName = otherUserName || (pet && !isOwner ? pet.owner?.name : 'Buyer');
  const closed = pet && isSold(pet) && !isOwner;

  return (
    <div className="flex h-[100dvh] flex-col">
      <Navbar />

      <main className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-0 py-0 sm:px-4 sm:py-6">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white sm:rounded-2xl sm:border sm:border-gray-200 sm:shadow-soft">
          {/* Header */}
          <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
            <BackButton fallback="/chats" label="" className="!px-1.5" />
            {pet ? (
              <Link to={`/pet/${petId}`} className="flex min-w-0 flex-1 items-center gap-3">
                <img src={pet.images?.[0] || PLACEHOLDER_IMAGE} alt="" className="h-11 w-11 rounded-xl object-cover" />
                <div className="min-w-0">
                  <p className="truncate font-semibold">{otherName || 'Chat'}</p>
                  <p className="truncate text-xs text-gray-500">{pet.title} · {formatPrice(pet.price)}</p>
                </div>
              </Link>
            ) : (
              <div className="h-11 flex-1 animate-pulse rounded-xl bg-gray-100" />
            )}
            <span className={`badge ${connected ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-gray-400'}`} />
              {connected ? 'Live' : 'Offline'}
            </span>
          </div>

          {/* Messages */}
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-cream px-4 py-5">
            {messages.length === 0 && (
              <div className="py-10 text-center text-sm text-gray-500">
                <p className="text-3xl">👋</p>
                <p className="mt-2">Say hello! Ask about the pet's health, temperament or when you can meet.</p>
                {!isOwner && !closed && (
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {['Is it still available?', 'Can I come and see it?', 'Is it vaccinated?', 'Is the price negotiable?'].map((reply) => (
                      <button key={reply} type="button" onClick={() => setText(reply)}
                        className="rounded-full border border-brand-200 bg-white px-3.5 py-2 text-sm font-medium text-brand-800 transition hover:bg-brand-50">
                        {reply}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {messages.map((m, i) => {
              const mine = String(m.sender) === String(user?.id);
              return (
                <div key={m._id || `${m.createdAt || ''}-${i}`} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-sm sm:max-w-md ${
                    mine ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md bg-white text-ink'
                  }`}>
                    <p className="whitespace-pre-wrap break-words">{m.content}</p>
                    <p className={`mt-1 text-right text-[10px] ${mine ? 'text-white/70' : 'text-gray-400'}`}>{timeOf(m.createdAt)}</p>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {error && <p role="alert" className="border-t border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

          {/* Composer */}
          {closed ? (
            <p className="border-t border-gray-100 p-4 text-center text-sm text-gray-500">This pet has been sold. New messages are closed.</p>
          ) : (
            <form onSubmit={sendMessage} className="flex items-center gap-2 border-t border-gray-100 p-3">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={1000}
                placeholder="Write a message..."
                aria-label="Message"
                className="flex-1 rounded-full border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm outline-none focus:border-brand-400 focus:bg-white focus:ring-4 focus:ring-brand-100"
              />
              <button type="submit" disabled={!text.trim()} aria-label="Send" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-600 text-white transition hover:bg-brand-700 disabled:opacity-40">
                <Send size={18} />
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
