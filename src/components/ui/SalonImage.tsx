import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface SalonImageProps {
  src?: string;
  alt: string;
  className?: string;
  label?: string;
  aspectClass?: string;
}

export const SalonImage: React.FC<SalonImageProps> = ({
  src,
  alt,
  className = '',
  label,
  aspectClass = 'aspect-[4/3]',
}) => {
  const [errored, setErrored] = useState(false);

  if (!src || errored) {
    return (
      <div
        className={`${aspectClass} ${className} relative overflow-hidden bg-gradient-to-br from-[#F5E1E6]/80 via-[#FFFCF7] to-[#EDE2CF]/70 flex flex-col items-center justify-center p-6 text-center`}
        role="img"
        aria-label={alt}
      >
        <div className="w-10 h-10 rounded-full border border-[#D4AF78]/50 flex items-center justify-center text-[#B76E79] mb-2.5">
          <Sparkles className="w-4 h-4 stroke-[1.5]" />
        </div>
        <span className="font-serif text-lg text-[#292929] leading-snug max-w-[20ch]">
          {label || alt}
        </span>
      </div>
    );
  }

  return (
    <div className={`${aspectClass} ${className} overflow-hidden bg-[#F5E1E6]/35`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setErrored(true)}
        className="w-full h-full object-cover transition-transform duration-500 ease-out"
        loading="lazy"
      />
    </div>
  );
};
