import { GENRE_OPTIONS } from '../types';

interface GenreSelectorProps {
  selectedGenres: string[];
  onChange: (nextGenres: string[]) => void;
}

export function GenreSelector({ selectedGenres, onChange }: GenreSelectorProps) {
  const toggleGenre = (genre: string) => {
    if (selectedGenres.includes(genre)) {
      onChange(selectedGenres.filter((item) => item !== genre));
      return;
    }
    if (selectedGenres.length >= 10) {
      return;
    }
    onChange([...selectedGenres, genre]);
  };

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Select genres">
      {GENRE_OPTIONS.map((genre) => {
        const isSelected = selectedGenres.includes(genre);
        return (
          <button
            key={genre}
            type="button"
            onClick={() => toggleGenre(genre)}
            aria-pressed={isSelected}
            className={`px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isSelected
                ? 'bg-white text-black border-white font-medium'
                : 'bg-black text-zinc-400 border-zinc-800 hover:border-zinc-600 hover:text-zinc-200'
            }`}
          >
            {genre}
          </button>
        );
      })}
    </div>
  );
}
