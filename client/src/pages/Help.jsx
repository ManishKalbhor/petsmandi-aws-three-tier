import { useSearchParams, Link } from 'react-router-dom';
import {
  BadgeCheck, CheckCircle2, CreditCard, Eye, HeartHandshake, MessageCircle, PackageCheck,
  Search, ShieldAlert, ShieldCheck, Camera, ClipboardCheck, Store
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import PageHeader from '../components/PageHeader';

const TABS = [
  { key: 'buying', label: 'Buying' },
  { key: 'selling', label: 'Selling' },
  { key: 'safety', label: 'Staying safe' }
];

const BUYING = [
  { icon: Search, title: 'Find a pet', text: 'Search by breed or city, and use Filters for price and age. Every ad you see has been checked by our team.' },
  { icon: MessageCircle, title: 'Chat with the owner', text: 'Ask about health, vaccinations and temperament. Arrange to meet the pet.' },
  { icon: HeartHandshake, title: 'Request to buy', text: 'When you\'re sure, tap "Request to buy". The seller accepts or declines.' },
  { icon: CreditCard, title: 'Pay securely', text: 'After the seller accepts, pay through Razorpay from your Account page. The pet is reserved for you.' },
  { icon: PackageCheck, title: 'Receive your pet', text: 'Once you have the pet, tap "I received the pet". Then you can rate the seller.' }
];

const SELLING = [
  { icon: Camera, title: 'Post your ad', text: 'Tap Sell, add clear photos and honest details. It takes about two minutes.' },
  { icon: ClipboardCheck, title: 'We review it', text: 'Our team checks every ad before it goes live. You\'ll get a notification either way.' },
  { icon: MessageCircle, title: 'Talk to buyers', text: 'Answer questions in Chats. Requests to buy appear under Account → My ads.' },
  { icon: BadgeCheck, title: 'Accept a buyer', text: 'Accepting reserves the pet for that buyer and closes other requests.' },
  { icon: Store, title: 'Hand over the pet', text: 'After the buyer pays, confirm the order and hand the pet over in person.' }
];

const SAFETY = [
  { icon: Eye, title: 'Meet the pet first', text: 'Always see the pet in person, in a safe public place or at the owner\'s home, before paying.' },
  { icon: ShieldCheck, title: 'Check health papers', text: 'Ask for the vaccination card and vet records. Puppies and kittens should be at least 8 weeks old.' },
  { icon: CreditCard, title: 'Pay only on PetsMandi', text: 'Never pay by UPI, bank transfer or cash "advance" outside the app. Secure payments are only through PetsMandi checkout.' },
  { icon: ShieldAlert, title: 'Protected animals are not allowed', text: 'Wild and protected species (such as Indian parakeets, munias and star tortoises) cannot be sold. Report ads that offer them.' }
];

function Steps({ items, numbered = true }) {
  return (
    <ol className="space-y-3">
      {items.map(({ icon: Icon, title, text }, index) => (
        <li key={title} className="card flex gap-4 p-4 sm:p-5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon size={22} /></span>
          <div>
            <h3 className="font-bold">{numbered && <span className="text-gray-300">{index + 1}. </span>}{title}</h3>
            <p className="mt-0.5 text-sm text-gray-600">{text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function Help() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === searchParams.get('tab')) ? searchParams.get('tab') : 'buying';

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-5 sm:py-8">
        <PageHeader title="How PetsMandi works" subtitle="Simple steps for buying and selling pets safely." />

        <div role="tablist" className="mb-5 flex gap-1 rounded-2xl bg-gray-100 p-1">
          {TABS.map(({ key, label }) => (
            <button key={key} role="tab" type="button" aria-selected={tab === key} onClick={() => setSearchParams({ tab: key }, { replace: true })}
              className={`flex-1 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${tab === key ? 'bg-white text-ink shadow-sm' : 'text-gray-500 hover:text-ink'}`}>
              {label}
            </button>
          ))}
        </div>

        {tab === 'buying' && <Steps items={BUYING} />}
        {tab === 'selling' && <Steps items={SELLING} />}
        {tab === 'safety' && <Steps items={SAFETY} numbered={false} />}

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          {tab === 'selling'
            ? <Link to="/sell" className="btn-accent flex-1">Post a pet</Link>
            : <Link to="/" className="btn-primary flex-1"><CheckCircle2 size={18} /> Start browsing pets</Link>}
        </div>
      </main>
      <Footer />
    </div>
  );
}
