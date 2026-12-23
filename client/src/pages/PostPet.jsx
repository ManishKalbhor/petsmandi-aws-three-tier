import { useContext, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bird, Camera, Cat, Dog, Fish, ShieldCheck, Sparkles, X } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import Navbar from '../components/Navbar';
import BackButton from '../components/BackButton';
import { PLACEHOLDER_IMAGE, errorMessage } from '../lib/format';
import { compressImage } from '../lib/compressImage';
import { fireConfetti } from '../lib/motion';
import { AGE_UNITS, GENDERS, HEALTH_FLAGS, INCLUDES, TRAITS, VACCINATION, fromYears, toYears } from '../lib/petOptions';

const MIN_DESCRIPTION = 30;

// Small toggle button used for gender, vaccination, health, personality and extras.
function Chip({ active, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-medium transition ${
        active ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
      }`}>
      {active && <span aria-hidden="true">✓</span>}{children}
    </button>
  );
}

// The server's placeholder for ads without photos is not a real photo.
const isPlaceholder = (url) => String(url).includes('photo-1543466835-00a7907e9de1');

const CATEGORY_OPTIONS = [
  { value: 'Dog', icon: Dog },
  { value: 'Cat', icon: Cat },
  { value: 'Bird', icon: Bird },
  { value: 'Fish', icon: Fish },
  { value: 'Other', icon: Sparkles }
];

const EMPTY_FORM = {
  title: '', category: 'Dog', breed: '', age: '', ageUnit: 'months', price: '', location: '', description: '',
  gender: 'UNKNOWN', color: '', vaccinated: 'UNKNOWN', health: {}, traits: [], includes: []
};

export default function PostPet() {
  const { id: editId } = useParams();
  const isEdit = Boolean(editId);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [existingImages, setExistingImages] = useState([]);
  const [selectedImages, setSelectedImages] = useState([]);
  const [imageError, setImageError] = useState('');
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [step, setStep] = useState(1);
  const [loadingPet, setLoadingPet] = useState(isEdit);
  const previewUrls = useRef(new Set());
  const { user } = useContext(AuthContext);
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    if (!isEdit) return;
    axios.get(`/api/pets/${editId}`)
      .then(({ data }) => {
        if (String(data.owner?._id) !== String(user?.id)) {
          setFormError('You can only edit your own ads.');
          return;
        }
        const age = fromYears(data.age);
        setFormData({
          title: data.title || '',
          category: data.category || 'Dog',
          breed: data.breed || '',
          age: age.amount,
          ageUnit: age.unit,
          price: String(data.price ?? ''),
          location: data.location || '',
          description: data.description || '',
          gender: data.gender || 'UNKNOWN',
          color: data.color || '',
          vaccinated: data.vaccinated || 'UNKNOWN',
          health: data.health || {},
          traits: data.traits || [],
          includes: data.includes || []
        });
        setExistingImages((data.images || []).filter((url) => !isPlaceholder(url)));
      })
      .catch((err) => setFormError(errorMessage(err, 'Unable to load this ad.')))
      .finally(() => setLoadingPet(false));
  }, [editId, isEdit, user?.id]);

  const set = (field) => (event) => setFormData((current) => ({ ...current, [field]: event.target.value }));
  const choose = (field, value) => setFormData((current) => ({ ...current, [field]: value }));
  const toggleIn = (field, value) => setFormData((current) => ({
    ...current,
    [field]: current[field].includes(value) ? current[field].filter((item) => item !== value) : [...current[field], value]
  }));
  const toggleHealth = (key) => setFormData((current) => ({ ...current, health: { ...current.health, [key]: !current.health[key] } }));

  // Everything the server needs, in the multipart form it expects.
  const appendFields = (payload) => {
    const { ageUnit, health, traits, includes, ...plain } = formData;
    Object.entries(plain).forEach(([key, value]) => payload.append(key, value));
    payload.set('age', String(toYears(formData.age, ageUnit)));
    payload.append('health', JSON.stringify(health));
    payload.append('traits', JSON.stringify(traits));
    payload.append('includes', JSON.stringify(includes));
  };

  const photoCount = existingImages.length + selectedImages.length;

  const handleImageChange = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length + photoCount > 5) {
      setImageError('You can have up to 5 photos.');
      return;
    }
    if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type))) {
      setImageError('Choose JPEG, PNG, WebP or GIF photos.');
      return;
    }
    if (files.some((file) => file.size > 25 * 1024 * 1024)) {
      setImageError('Each photo must be smaller than 25 MB.');
      return;
    }

    // Shrink photos before upload (big phone photos become a few hundred KB).
    setProcessing(true);
    const compressed = await Promise.all(files.map((file) => compressImage(file)));
    setProcessing(false);

    if (compressed.some((file) => file.size > 5 * 1024 * 1024)) {
      setImageError('A photo is still larger than 5 MB after resizing. Please choose a smaller one.');
      return;
    }

    setImageError('');
    setSelectedImages((current) => [
      ...current,
      ...compressed.map((file) => {
        const preview = URL.createObjectURL(file);
        previewUrls.current.add(preview);
        return { file, preview };
      })
    ]);
  };

  const removeExisting = (url) => setExistingImages((current) => current.filter((item) => item !== url));

  const removeImage = (index) => {
    setSelectedImages((current) => {
      previewUrls.current.delete(current[index].preview);
      URL.revokeObjectURL(current[index].preview);
      return current.filter((_, i) => i !== index);
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    setLoading(true);
    try {
      if (isEdit) {
        const payload = new FormData();
        appendFields(payload);
        payload.append('keepImages', JSON.stringify(existingImages));
        selectedImages.forEach(({ file }) => payload.append('images', file));
        const { data } = await axios.put(`/api/pets/${editId}`, payload);
        toast(data?.moderationStatus === 'APPROVED'
          ? 'Your ad was updated.'
          : "Changes saved and sent for review. We'll notify you when it's live again.", 'success');
        navigate('/profile?tab=ads');
      } else {
        const payload = new FormData();
        appendFields(payload);
        selectedImages.forEach(({ file }) => payload.append('images', file));
        const { data } = await axios.post('/api/pets', payload);
        fireConfetti();
        toast(data?.moderationStatus === 'APPROVED'
          ? 'Your ad is live! 🎉'
          : 'Ad submitted! Our team will review it and notify you when it goes live.', 'success');
        navigate('/profile?tab=ads');
      }
    } catch (err) {
      if (err.response?.status !== 401) setFormError(errorMessage(err, 'Unable to save your ad. Please try again.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setLoading(false);
    }
  };

  // ----- Wizard: one short screen per step instead of one long form -----
  const STEPS = ['Pet', 'Health', 'Photos', 'Price'];
  const goToStep = (next) => {
    setStep(next);
    setFormError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  // Each step is its own form, so the browser checks that step's required fields.
  const onStepSubmit = (event) => {
    if (step < STEPS.length) {
      event.preventDefault();
      goToStep(step + 1);
      return;
    }
    handleSubmit(event);
  };
  const goBack = () => (step > 1 ? goToStep(step - 1) : (window.history.state?.idx > 0 ? navigate(-1) : navigate(isEdit ? `/pet/${editId}` : '/')));
  const cover = existingImages[0] || selectedImages[0]?.preview;

  return (
    <div className="min-h-screen pb-10">
      <Navbar />

      <main className="mx-auto max-w-2xl px-4 py-5 sm:py-8">
        <BackButton onClick={goBack} label={step > 1 ? `Back to ${STEPS[step - 2].toLowerCase()}` : 'Back'} />
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">{isEdit ? 'Edit your ad' : 'Post a pet'}</h1>

        {/* Step indicator */}
        <ol className="mt-4 grid grid-cols-4 gap-2" aria-label="Steps">
          {STEPS.map((label, index) => {
            const number = index + 1;
            const done = number < step;
            const current = number === step;
            return (
              <li key={label}>
                <button type="button" disabled={number > step} onClick={() => goToStep(number)} className="w-full text-left disabled:cursor-default" aria-current={current ? 'step' : undefined}>
                  <span className={`block h-1.5 rounded-full ${done || current ? 'bg-brand-600' : 'bg-gray-200'}`} />
                  <span className={`mt-1.5 block text-xs font-semibold ${current ? 'text-brand-700' : done ? 'text-ink' : 'text-gray-400'}`}>
                    {number}. {label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {formError && <p role="alert" className="alert-error mt-5">{formError}</p>}

        {loadingPet ? (
          <div className="card mt-5 h-80 animate-pulse" />
        ) : (
          <form onSubmit={onStepSubmit} className="mt-5 space-y-5">
            {/* Step 1: the pet */}
            {step === 1 && (
              <section className="card space-y-5 p-5 sm:p-6">
                <div>
                  <h2 className="font-bold">What kind of pet?</h2>
                  <div className="mt-3 grid grid-cols-5 gap-1.5 sm:gap-2">
                    {CATEGORY_OPTIONS.map(({ value, icon: Icon }) => {
                      const active = formData.category === value;
                      return (
                        <label key={value} className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-2 px-1 py-3 text-xs font-semibold transition sm:gap-2 sm:p-4 sm:text-sm ${
                          active ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'
                        }`}>
                          <input type="radio" name="category" value={value} checked={active} onChange={set('category')} className="sr-only" />
                          <Icon size={24} />
                          {value}
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label htmlFor="title" className="label">Ad title</label>
                  <input id="title" required maxLength={120} value={formData.title} onChange={set('title')} className="input"
                    placeholder="e.g. Playful Golden Retriever puppy" />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="breed" className="label">Breed</label>
                    <input id="breed" required maxLength={60} value={formData.breed} onChange={set('breed')} className="input" placeholder="e.g. Labrador" />
                  </div>
                  <div>
                    <label htmlFor="age" className="label">Age</label>
                    <div className="flex gap-2">
                      <input id="age" required inputMode="decimal" pattern="[0-9]+(\.[0-9]+)?" value={formData.age} onChange={set('age')} className="input w-24" placeholder="e.g. 3" />
                      <select aria-label="Age unit" value={formData.ageUnit} onChange={set('ageUnit')} className="input flex-1">
                        {AGE_UNITS.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
                      </select>
                    </div>
                  </div>
                </div>
                <div>
                  <p className="label">Gender</p>
                  <div className="flex flex-wrap gap-2">
                    {GENDERS.map((gender) => (
                      <Chip key={gender.value} active={formData.gender === gender.value} onClick={() => choose('gender', gender.value)}>
                        {gender.symbol && <span aria-hidden="true">{gender.symbol}</span>}{gender.label}
                      </Chip>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* Step 2: health & personality */}
            {step === 2 && (
              <section className="card space-y-6 p-5 sm:p-6">
                <div>
                  <h2 className="font-bold">Vaccinations</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {VACCINATION.map((option) => (
                      <Chip key={option.value} active={formData.vaccinated === option.value} onClick={() => choose('vaccinated', option.value)}>{option.label}</Chip>
                    ))}
                  </div>
                </div>
                <div>
                  <h2 className="font-bold">Health <span className="font-normal text-gray-400">(tap all that apply)</span></h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {HEALTH_FLAGS.map((flag) => (
                      <Chip key={flag.key} active={Boolean(formData.health[flag.key])} onClick={() => toggleHealth(flag.key)}>{flag.label}</Chip>
                    ))}
                  </div>
                </div>
                <div>
                  <h2 className="font-bold">Personality</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {TRAITS.map((trait) => (
                      <Chip key={trait.value} active={formData.traits.includes(trait.value)} onClick={() => toggleIn('traits', trait.value)}>
                        <span aria-hidden="true">{trait.emoji}</span>{trait.label}
                      </Chip>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="color" className="label">Colour <span className="font-normal text-gray-400">(optional)</span></label>
                  <input id="color" maxLength={40} value={formData.color} onChange={set('color')} className="input" placeholder="e.g. Golden, black & white" />
                </div>
              </section>
            )}

            {/* Step 3: photos */}
            {step === 3 && (
              <section className="card p-5 sm:p-6">
                <h2 className="font-bold">Add photos</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Up to 5 photos. The first one is the cover. Clear, real photos get approved faster.
                </p>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  {existingImages.map((src, index) => (
                    <div key={src} className="relative">
                      <img src={src} alt="" className="aspect-square w-full rounded-xl object-cover" />
                      {index === 0 && <span className="badge absolute bottom-1.5 left-1.5 bg-white/90 text-gray-700">Cover</span>}
                      <button type="button" onClick={() => removeExisting(src)} aria-label={`Remove photo ${index + 1}`}
                        className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-white text-gray-600 shadow hover:text-red-600">
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                  {selectedImages.map(({ file, preview }, index) => (
                    <div key={preview} className="relative">
                      <img src={preview} alt={file.name} className="aspect-square w-full rounded-xl object-cover" />
                      {existingImages.length === 0 && index === 0 && <span className="badge absolute bottom-1.5 left-1.5 bg-white/90 text-gray-700">Cover</span>}
                      {isEdit && <span className="badge absolute right-1.5 top-1.5 bg-brand-600 text-white">New</span>}
                      <button type="button" onClick={() => removeImage(index)} aria-label={`Remove ${file.name}`}
                        className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-white text-gray-600 shadow hover:text-red-600">
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                  {photoCount < 5 && (
                    <label className={`flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-gray-300 text-gray-500 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 ${processing ? 'pointer-events-none opacity-60' : ''}`}>
                      <Camera size={26} />
                      <span className="text-xs font-semibold">{processing ? 'Preparing...' : 'Add photo'}</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={handleImageChange} disabled={processing} className="sr-only" />
                    </label>
                  )}
                </div>
                {imageError && <p className="mt-2 text-sm text-red-600">{imageError}</p>}
                {photoCount === 0 && <p className="hint mt-3">No photos? You can continue, but ads with photos sell much faster.</p>}
              </section>
            )}

            {/* Step 4: price, place and description */}
            {step === 4 && (
              <>
                <section className="card space-y-5 p-5 sm:p-6">
                  <div className="grid grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <label htmlFor="price" className="label">Price (₹)</label>
                      <input id="price" required inputMode="numeric" pattern="[0-9]+" value={formData.price}
                        onChange={(e) => setFormData((current) => ({ ...current, price: e.target.value.replace(/\D/g, '') }))}
                        className="input" placeholder="e.g. 15000" />
                    </div>
                    <div>
                      <label htmlFor="location" className="label">City / area</label>
                      <input id="location" required maxLength={100} value={formData.location} onChange={set('location')} className="input" placeholder="e.g. Pune" />
                    </div>
                  </div>
                  <div>
                    <p className="label">Comes with <span className="font-normal text-gray-400">(optional)</span></p>
                    <div className="flex flex-wrap gap-2">
                      {INCLUDES.map((item) => (
                        <Chip key={item.value} active={formData.includes.includes(item.value)} onClick={() => toggleIn('includes', item.value)}>
                          <span aria-hidden="true">{item.emoji}</span>{item.label}
                        </Chip>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="description" className="label">Description</label>
                    <textarea id="description" required minLength={MIN_DESCRIPTION} maxLength={2000} rows={5} value={formData.description} onChange={set('description')} className="input"
                      placeholder="What's your pet like day to day? Diet, routine, why you're rehoming, and when buyers can visit." />
                    <div className="mt-1 flex justify-between gap-2 text-xs">
                      <span className={formData.description.trim().length >= MIN_DESCRIPTION ? 'text-emerald-600' : 'text-gray-500'}>
                        {formData.description.trim().length >= MIN_DESCRIPTION ? '✓ Good length' : `At least ${MIN_DESCRIPTION} characters`}
                      </span>
                      <span className="text-gray-400">{formData.description.length} / 2000</span>
                    </div>
                  </div>
                </section>

                {/* Quick preview of the ad */}
                <section className="card flex items-center gap-3 p-4">
                  <img src={cover || PLACEHOLDER_IMAGE} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Preview</p>
                    <p className="truncate font-semibold">{formData.title || 'Your ad title'}</p>
                    <p className="text-sm text-gray-500">{formData.category} · {formData.breed || 'Breed'} · {photoCount} {photoCount === 1 ? 'photo' : 'photos'}</p>
                  </div>
                </section>

                <p className="flex items-start gap-2.5 rounded-2xl border border-brand-100 bg-brand-50 p-3.5 text-sm text-brand-800">
                  <ShieldCheck size={18} className="mt-0.5 shrink-0 text-brand-600" />
                  <span>
                    {isEdit ? 'Your changes will be checked by our team before buyers see them.' : 'Our team checks every ad before it goes live.'} We'll notify you once it's reviewed.
                  </span>
                </p>
              </>
            )}

            {/* Navigation */}
            <div className="flex gap-3">
              {step > 1 ? (
                <button type="button" onClick={() => goToStep(step - 1)} className="btn-outline flex-1">Back</button>
              ) : (
                <Link to={isEdit ? `/pet/${editId}` : '/'} className="btn-outline flex-1">Cancel</Link>
              )}
              <button type="submit" disabled={loading || processing || Boolean(isEdit && formError && !formData.title)} className="btn-accent flex-[2]">
                {step < STEPS.length ? 'Next' : loading ? 'Saving...' : isEdit ? 'Save changes' : 'Post my ad'}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
