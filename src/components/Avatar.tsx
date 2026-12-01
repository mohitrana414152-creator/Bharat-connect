import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { isValidSafeUrl } from '../lib/validation';

interface AvatarProps {
  name: string;
  photoURL?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
  showOnline?: boolean;
  isVerified?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-8 w-8 text-xs',
  sm: 'h-10 w-10 text-sm',
  md: 'h-12 w-12 text-base',
  lg: 'h-16 w-16 text-xl',
  xl: 'h-24 w-24 text-2xl',
};

export const Avatar: React.FC<AvatarProps> = ({
  name,
  photoURL,
  size = 'md',
  isOnline = false,
  showOnline = false,
  isVerified = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const initials = (name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const validPhoto = !imgError && isValidSafeUrl(photoURL);

  return (
    <div className="relative inline-flex shrink-0">
      {validPhoto ? (
        <img
          src={photoURL}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${SIZE_CLASSES[size]} rounded-full bg-indigo-800 text-white dark:bg-indigo-700 flex items-center justify-center font-display font-semibold select-none`}
        >
          {initials}
        </div>
      )}

      {showOnline && isOnline && (
        <span
          title="Online now"
          className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
        />
      )}

      {isVerified && (
        <span
          title="Verified account"
          className="absolute -top-0.5 -right-0.5 rounded-full bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-400"
        >
          <CheckCircle2 className="h-4 w-4 fill-indigo-600 text-white dark:fill-indigo-500" />
        </span>
      )}
    </div>
  );
};
