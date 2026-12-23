import BackButton from './BackButton';

// Consistent page top: back button, title, optional subtitle and actions.
export default function PageHeader({ title, subtitle, fallback = '/', actions = null, badge = null }) {
  return (
    <div className="mb-5 sm:mb-6">
      <BackButton fallback={fallback} />
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {badge}
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-gray-500 sm:text-base">{subtitle}</p>}
        </div>
        {actions}
      </div>
    </div>
  );
}
