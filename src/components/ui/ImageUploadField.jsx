import { useRef, useState } from 'react';
import { ImagePlus, Link2, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { ACCEPTED_IMAGES, uploadImage } from '@/lib/uploadImage';

const overlayButton =
    'flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg bg-black/70 text-white hover:bg-black/85 transition-colors cursor-pointer disabled:opacity-60';

/** The lead photo, shown at article size. Upload, drop a file, or use a link. */
export default function ImageUploadField({ value, onChange }) {
    const inputRef = useRef(null);
    const [progress, setProgress] = useState(null);
    const [error, setError] = useState(null);
    const [dragOver, setDragOver] = useState(false);
    const [linking, setLinking] = useState(false);
    const [link, setLink] = useState('');

    const uploading = progress !== null;

    const upload = async (file) => {
        if (!file || uploading) return;

        setError(null);
        setProgress(0);

        try {
            onChange(await uploadImage(file, setProgress));
        } catch (err) {
            setError(err?.message || 'The photo could not be uploaded. Try again.');
        } finally {
            setProgress(null);
        }
    };

    const applyLink = () => {
        if (!/^https?:\/\/\S+$/i.test(link.trim())) {
            setError('Paste a full image address that starts with https://');
            return;
        }

        setError(null);
        onChange(link.trim());
        setLink('');
        setLinking(false);
    };

    const choose = () => inputRef.current?.click();

    return (
        <div>
            <div
                onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    upload(e.dataTransfer.files?.[0]);
                }}
                className={`relative rounded-2xl overflow-hidden ${dragOver ? 'ring-2 ring-primary' : ''}`}
            >
                {value ? (
                    <>
                        <img src={value} alt="Lead" className="w-full h-auto min-h-40 max-h-125 object-cover bg-surface-alt dark:bg-surface-dark" />
                        <div className="absolute bottom-3 right-3 flex gap-2">
                            <button type="button" onClick={choose} disabled={uploading} className={overlayButton}>
                                {uploading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                                {uploading ? `Uploading ${progress}%` : 'Replace'}
                            </button>
                            <button type="button" onClick={() => onChange('')} disabled={uploading} className={overlayButton}>
                                <Trash2 size={15} /> Remove
                            </button>
                        </div>
                    </>
                ) : (
                    <button
                        type="button"
                        onClick={choose}
                        disabled={uploading}
                        className="w-full flex flex-col items-center justify-center gap-2 py-14 px-6 rounded-2xl border-2 border-dashed border-border dark:border-border-dark text-text-secondary dark:text-text-muted hover:border-primary hover:text-primary transition-colors cursor-pointer disabled:cursor-wait"
                    >
                        {uploading ? <Loader2 size={26} className="animate-spin" /> : <ImagePlus size={26} />}
                        <span className="text-base font-semibold">{uploading ? `Uploading ${progress}%` : 'Add the lead photo'}</span>
                        {!uploading && <span className="text-sm">Click to choose a file, or drop one here. Up to 8MB.</span>}
                    </button>
                )}
            </div>

            <input
                ref={inputRef}
                type="file"
                accept={ACCEPTED_IMAGES}
                onChange={(e) => {
                    upload(e.target.files?.[0]);
                    e.target.value = '';
                }}
                className="hidden"
            />

            {linking ? (
                <div className="flex gap-2 mt-3">
                    <input
                        type="url"
                        autoFocus
                        aria-label="Image address"
                        placeholder="https://"
                        value={link}
                        onChange={(e) => setLink(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                applyLink();
                            }
                            if (e.key === 'Escape') setLinking(false);
                        }}
                        maxLength={1000}
                        className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-border dark:border-border-dark bg-white dark:bg-surface-dark focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                    <button type="button" onClick={applyLink} className="px-4 py-2 text-sm font-semibold rounded-lg bg-text-primary text-white dark:bg-surface-dark cursor-pointer">
                        Use image
                    </button>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={() => setLinking(true)}
                    className="flex items-center gap-1.5 mt-3 text-sm text-text-secondary dark:text-text-muted hover:text-primary cursor-pointer"
                >
                    <Link2 size={15} /> Use an image link instead
                </button>
            )}

            {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        </div>
    );
}
