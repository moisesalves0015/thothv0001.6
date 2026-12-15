import { useState, useCallback, useEffect } from 'react';
import { Post } from '../types';
import { PostService } from '../modules/post/post.service';
import { auth } from '../firebase';

const INITIAL_FEED_BATCH = 12;
const FEED_BATCH_STEP = 12;

export const useFeed = (activeFilter: string) => {
    const [posts, setPosts] = useState<Post[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [pageLimit, setPageLimit] = useState(INITIAL_FEED_BATCH);
    const [hasMore, setHasMore] = useState(false);

    useEffect(() => {
        setPageLimit(INITIAL_FEED_BATCH);
    }, [activeFilter]);

    const fetchPosts = useCallback(async (targetLimit = pageLimit) => {
        try {
            if (auth.currentUser) {
                let feedPosts: Post[] = [];
                if (activeFilter === 'bookmarks') {
                    feedPosts = await PostService.getBookmarkedPosts(auth.currentUser.uid, targetLimit);
                } else {
                    feedPosts = await PostService.getFeedPosts(auth.currentUser.uid, targetLimit);
                }
                setPosts(feedPosts);
                setHasMore(feedPosts.length >= targetLimit);
            }
        } catch (error) {
            console.error("Error fetching feed:", error);
        } finally {
            setLoading(false);
            setRefreshing(false);
            setLoadingMore(false);
        }
    }, [activeFilter, pageLimit]);

    useEffect(() => {
        fetchPosts(pageLimit);
    }, [fetchPosts, pageLimit]);

    const handleRefresh = async () => {
        setRefreshing(true);
        await fetchPosts(pageLimit);
    };

    const loadMore = async () => {
        if (loadingMore || !hasMore) return;
        setLoadingMore(true);
        const nextLimit = pageLimit + FEED_BATCH_STEP;
        setPageLimit(nextLimit);
    };

    return { posts, loading, refreshing, loadingMore, hasMore, loadMore, handleRefresh, fetchPosts, setPosts };
};
