import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminApi, normalizeError } from '@/lib/api';
import PostForm from '@/components/admin/PostForm';
import { useToast } from '@/contexts/FeedbackContext';

export default function CreatePost() {
    const navigate = useNavigate();
    const [submitting, setSubmitting] = useState(false);
    const notify = useToast();

    const handleSubmit = async ({ payload, status }) => {
        if (!payload.title || payload.title.length < 3) {
            notify({ tone: 'error', text: 'Give the story a headline first.' });
            return null;
        }

        if (!payload.content?.trim()) {
            notify({ tone: 'error', text: 'The story needs a body before it can be saved.' });
            return null;
        }

        setSubmitting(true);

        try {
            const result = await adminApi.createPost({ ...payload, status });

            navigate(
                status === 'published' ? '/onlyadmindashboard/posts?status=published' : '/onlyadmindashboard/posts?status=draft',
                { replace: true }
            );

            return result.data;
        } catch (err) {
            notify({ tone: 'error', text: normalizeError(err).message });
            return null;
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <PostForm
            onSubmit={handleSubmit}
            submitting={submitting}
        />
    );
}
