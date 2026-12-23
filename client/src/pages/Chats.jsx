import { useEffect, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { PLACEHOLDER_IMAGE } from '../lib/format';

export default function Chats() {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get('/api/chat/conversations')
      .then((response) => setConversations(response.data))
      .catch(() => setConversations([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen pb-16">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-5 sm:py-8">
        <PageHeader title="Messages" subtitle="Your conversations with buyers and sellers." />

        <div className="card divide-y divide-gray-100 overflow-hidden">
          {loading && Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 p-4">
              <div className="h-14 w-14 animate-pulse rounded-xl bg-gray-100" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-1/3 animate-pulse rounded bg-gray-100" />
                <div className="h-3 w-2/3 animate-pulse rounded bg-gray-100" />
              </div>
            </div>
          ))}

          {!loading && conversations.length === 0 && (
            <div className="p-12 text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600"><MessageCircle size={26} /></span>
              <h2 className="mt-4 font-bold">No conversations yet</h2>
              <p className="mt-1 text-sm text-gray-500">Open a pet's page and tap “Chat with owner” to start one.</p>
              <Link to="/" className="btn-primary mt-5">Browse pets</Link>
            </div>
          )}

          {conversations.map((conversation) => (
            <Link
              key={`${conversation.petId}_${conversation.otherUserId}`}
              to={`/chat/${conversation.petId}/${conversation.otherUserId}`}
              className="flex items-center gap-4 p-4 transition hover:bg-gray-50"
            >
              <div className="relative shrink-0">
                <img src={conversation.petImage || PLACEHOLDER_IMAGE} alt="" className="h-14 w-14 rounded-xl object-cover" />
                <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-brand-600 text-[11px] font-bold text-white">
                  {(conversation.otherUserName || 'U').charAt(0).toUpperCase()}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="truncate font-semibold">{conversation.otherUserName}</h2>
                  {conversation.isSold && <span className="badge bg-gray-100 text-gray-600">Sold</span>}
                </div>
                <p className="truncate text-sm text-brand-700">{conversation.petTitle}</p>
                <p className="mt-0.5 truncate text-sm text-gray-500">{conversation.lastMessage}</p>
              </div>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
