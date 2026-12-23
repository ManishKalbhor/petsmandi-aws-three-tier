import { Link } from 'react-router-dom';
import Logo from './Logo';
import { categoryPlural } from '../lib/format';

export default function Footer() {
  return (
    <footer className="mt-16 hidden border-t border-gray-200 bg-white md:block">
      <div className="container-page grid grid-cols-2 gap-x-6 gap-y-8 py-8 sm:grid-cols-3 sm:py-10">
        <div className="col-span-2 space-y-3 sm:col-span-1">
          <Logo />
          <p className="max-w-xs text-sm text-gray-500">
            A friendly marketplace to find, adopt and sell pets from owners near you.
          </p>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold text-ink">Browse</h3>
          <ul className="space-y-2 text-sm text-gray-500">
            {['Dog', 'Cat', 'Bird', 'Fish', 'Other'].map((category) => (
              <li key={category}>
                <Link to={`/?category=${category}`} className="hover:text-brand-700">{categoryPlural(category)}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-3 text-sm font-semibold text-ink">Stay safe</h3>
          <ul className="space-y-2 text-sm text-gray-500">
            <li>Meet the pet before you pay.</li>
            <li>Check the vaccination and health card.</li>
            <li>Pay only through PetsMandi checkout.</li>
            <li><Link to="/help" className="font-semibold text-brand-700 hover:underline">How PetsMandi works →</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-gray-100 py-4 text-center text-xs text-gray-400">
        © {new Date().getFullYear()} PetsMandi. Made with care for pets.
      </div>
    </footer>
  );
}
