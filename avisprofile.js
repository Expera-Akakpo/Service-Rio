document.addEventListener('DOMContentLoaded', async () => {
    // affichage de connexion/déconnexion dans la navbar
    const authSection = document.getElementById('auth-section');
    // Assurez-vous que le client Supabase est bien chargé (via global.js)
    if (typeof supabaseClient === 'undefined') {
        console.error('Le client Supabase n\'est pas défini. Assurez-vous que global.js est chargé avant ce script.');
        return;
    }

    /**
     * Gère la déconnexion de l'utilisateur.
     */
    async function logout() {
        const { error } = await supabaseClient.auth.signOut();
        if (error) {
            console.error('Erreur lors de la déconnexion:', error.message);
        } else {
            // Redirige l'utilisateur vers la page de connexion après la déconnexion.
            window.location.href = 'login.html';
        }
    }

    // 1. Vérifier si un utilisateur est actuellement connecté
    const { data: { user } } = await supabaseClient.auth.getUser();
    const isAuthenticated = !!user; // true si l'utilisateur est connecté, sinon false

    // 2. Mettre à jour la barre de navigation en fonction de l'état de connexion
    if (isAuthenticated) {
        // L'utilisateur est connecté : on cherche son profil
        let userProfileHtml = '';

        // Essayer de récupérer un profil d'entreprise
        const { data: businessProfile } = await supabaseClient
            .from('businesses')
            .select('company_name, logo_url')
            .eq('id', user.id)
            .single();

        if (businessProfile) {
            // Afficher les informations de l'entreprise
            userProfileHtml = `
                <div class="user-profile">
                    <div class="d-flex justify-content-center align-items-center">
                        <img src="${businessProfile.logo_url || 'https://via.placeholder.com/30'}" alt="${businessProfile.company_name}">
                        &nbsp;<span style="font-size: 1rem;">${businessProfile.company_name}</span>
                    </div>
                    <a href="#" class="logout-btn nav-link" id="logout-btn">Déconnexion</a>
                </div>
            `;
        } else {
            // Si ce n'est pas une entreprise, chercher un profil simple
            const { data: simpleProfile } = await supabaseClient
                .from('profiles')
                .select('first_name, last_name, photo')
                .eq('id', user.id)
                .single();

            if (simpleProfile) {
                const fullName = `${simpleProfile.first_name || ''} ${simpleProfile.last_name || ''}`.trim();
                // Afficher les informations de l'utilisateur
                userProfileHtml = `
                    <div class="user-profile">
                        <div class="d-flex justify-content-center align-items-center">
                            <img src="${simpleProfile.photo || 'https://via.placeholder.com/30'}" alt="${fullName}">
                            &nbsp;<span style="font-size: 1rem;">${fullName}</span>
                        </div>
                        <a href="#" class="logout-btn nav-link" id="logout-btn">Déconnexion</a>
                    </div>
                `;
            } else {
                // Si aucun profil n'est trouvé, afficher un bouton de connexion par défaut
                userProfileHtml = '<a href="login.html" class="auth-btn nav-link">Connexion/Inscription</a>';
            }
        }

        authSection.innerHTML = userProfileHtml;

        // Ajouter l'événement de clic sur le bouton de déconnexion
        const logoutBtn = document.getElementById('logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', async (e) => {
                e.preventDefault();
                await logout();
            });
        }

    } else {
        // L'utilisateur n'est pas connecté : afficher le bouton de connexion
        authSection.innerHTML = '<a href="login.html" class="auth-btn nav-link">Connexion/Inscription</a>';
    }

    // --- Principale ---
    const loadingEl = document.getElementById('loading-profile');
    const profileContentEl = document.getElementById('profile-content');
    const sellerPhotoEl = document.getElementById('seller-photo');
    const sellerNameEl = document.getElementById('seller-name');
    const commentsListEl = document.getElementById('comments-list');
    const commentFormContainer = document.getElementById('comment-form-container');
    const commentForm = document.getElementById('comment-form');
    const commentLoginPrompt = document.getElementById('comment-login-prompt');
    const ratingLoginPrompt = document.getElementById('rating-login-prompt');
    const likeBtn = document.getElementById('like-btn');
    const dislikeBtn = document.getElementById('dislike-btn');
    const likesCountEl = document.getElementById('likes-count');
    const dislikesCountEl = document.getElementById('dislikes-count');

    // Ajout d'un nouvel élément pour les messages d'erreur
    const reviewErrorEl = document.createElement('div');
    reviewErrorEl.className = 'alert alert-danger d-none mt-3';
    commentFormContainer.appendChild(reviewErrorEl);

    // --- Récupération des paramètres et de l'utilisateur ---
    const params = new URLSearchParams(window.location.search);
    const sellerId = params.get('id');

    if (!sellerId) {
        profileContentEl.innerHTML = '<div class="alert alert-danger">Profil non trouvé. Aucun ID de vendeur fourni.</div>';
        loadingEl.style.display = 'none';
        profileContentEl.classList.remove('d-none');
        return;
    }

    // Récupère l'utilisateur connecté directement depuis Supabase.
    const { data: { user: currentUser }, error: userError } = await supabaseClient.auth.getUser();

    // --- Fonctions de récupération des données (Fetch) ---

    /**
     * Récupère le profil public d'un vendeur (entreprise ou simple).
     * @param {string} id - L'UUID du vendeur.
     * @returns {object} - L'objet du profil avec nom et photo.
     */
    const fetchSellerProfile = async (id) => {
        // Essayer de trouver un profil entreprise
        const { data: business } = await supabaseClient.from('businesses').select('company_name, logo_url').eq('id', id).single();
        if (business) return { profile: { name: business.company_name, photo: business.logo_url } };

        // Sinon, chercher un profil simple
        const { data: simple } = await supabaseClient.from('profiles').select('first_name, last_name, photo').eq('id', id).single();
        if (simple) return { profile: { name: `${simple.first_name || ''} ${simple.last_name || ''}`.trim(), photo: simple.photo } };

        // Utilisez une URL d'image de secours plus fiable
        return { profile: { name: 'Utilisateur Inconnu', photo: 'https://placehold.co/150x150/d3d3d3/ffffff?text=U' } };
    };

    /**
     * Récupère les avis d'un vendeur avec les informations du commentateur.
     * @param {string} id - L'UUID du vendeur.
     * @returns {object} - Un objet contenant la liste des avis.
     */
    const fetchSellerReviews = async (id) => {
        const { data: reviews, error } = await supabaseClient
            .from('seller_reviews')
            .select('*')
            .eq('seller_id', id)
            .eq('is_deleted', false)
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Error fetching reviews:', error);
            return { reviews: null, error };
        }

        if (!reviews || reviews.length === 0) {
            return { reviews: [], error: null };
        }

        const reviewerIds = [...new Set(reviews.map(r => r.reviewer_id))];

        const { data: profiles, error: profilesError } = await supabaseClient
            .from('profiles')
            .select('id, first_name, last_name, photo')
            .in('id', reviewerIds);

        if (profilesError) {
            console.error('Error fetching reviewer profiles:', profilesError);
            return { reviews: [], error: profilesError };
        }

        const profilesMap = new Map(profiles.map(p => [p.id, p]));

        const mergedReviews = reviews.map(review => {
            const reviewer_profile = profilesMap.get(review.reviewer_id) || {};
            return { ...review, reviewer_profile };
        });

        return { reviews: mergedReviews, error: null };
    };

    /**
     * Récupère les évaluations (likes/dislikes) pour un vendeur.
     * @param {string} id - L'UUID du vendeur.
     * @returns {object} - Un objet avec les comptes et le vote de l'utilisateur actuel.
     */
    const fetchSellerRatings = async (id) => {
        const { data, error } = await supabaseClient.from('seller_ratings').select('rating_type, rater_id').eq('seller_id', id);
        if (error) return { likes: 0, dislikes: 0, userRating: null };

        const likes = data.filter(r => r.rating_type === 'like').length;
        const dislikes = data.filter(r => r.rating_type === 'dislike').length;
        const userRating = currentUser ? data.find(r => r.rater_id === currentUser.id)?.rating_type : null;

        return { likes, dislikes, userRating };
    };

    // --- Fonctions d'affichage et de création d'éléments ---

    /**
     * Crée l'élément HTML pour un seul commentaire.
     * @param {object} review - L'objet de l'avis.
     * @returns {HTMLElement} - L'élément div de la carte de commentaire.
     */
    const createCommentElement = (review) => {
        const reviewerName = (review.reviewer_profile && (review.reviewer_profile.first_name || review.reviewer_profile.last_name))
            ? `${review.reviewer_profile.first_name || ''} ${review.reviewer_profile.last_name || ''}`.trim()
            : 'Quelqu\'un';
        const reviewerPhoto = review.reviewer_profile?.photo || 'https://placehold.co/40x40/d3d3d3/ffffff?text=U';
        const isOwner = currentUser && currentUser.id === review.reviewer_id;

        const commentCard = document.createElement('div');
        commentCard.className = 'card comment-card p-3 mb-3';
        commentCard.setAttribute('data-id', review.id);

        let deleteButtonHtml = '';
        if (isOwner) {
            deleteButtonHtml = `
                <button class="btn btn-sm btn-outline-danger delete-comment-btn" data-id="${review.id}">
                    <i class="fas fa-trash"></i>
                </button>
            `;
        }

        commentCard.innerHTML = `
            <div class="d-flex align-items-center mb-2 justify-content-between">
                <div class="d-flex align-items-center">
                    <img src="${reviewerPhoto}" alt="${reviewerName}" class="rounded-circle me-3">
                    <h6 class="mb-0">${reviewerName}</h6>
                </div>
                ${deleteButtonHtml}
            </div>
            <p class="mb-0 aucun-produit">${review.content}</p>
        `;
        return commentCard;
    };

    const displaySellerProfile = (profile) => {
        if (!profile) return;
        sellerNameEl.textContent = profile.name;
        sellerPhotoEl.src = profile.photo;
        document.title = `${profile.name} - Profil Vendeur`;
    };

    const displayRatings = (likes, dislikes, userRating) => {
        likesCountEl.textContent = likes;
        dislikesCountEl.textContent = dislikes;
        likeBtn.className = 'btn btn-outline-success';
        dislikeBtn.className = 'btn btn-outline-danger';

        if (userRating === 'like') {
            likeBtn.className = 'btn btn-success';
        } else if (userRating === 'dislike') {
            dislikeBtn.className = 'btn btn-danger';
        }
    };

    const displayReviews = (reviews) => {
        commentsListEl.innerHTML = '';
        if (!reviews || reviews.length === 0) {
            commentsListEl.innerHTML = '<p class="text-muted">Ce vendeur n\'a pas encore reçu d\'avis.</p>';
            return;
        }
        reviews.forEach(review => {
            const commentCard = createCommentElement(review);
            commentsListEl.appendChild(commentCard);
        });
        attachDeleteEventListeners();
    };

    const updateAuthStateUI = (user) => {
        const isUserLoggedIn = !!user;
        commentFormContainer.classList.toggle('d-none', !isUserLoggedIn);
        commentLoginPrompt.classList.toggle('d-none', isUserLoggedIn);
        ratingLoginPrompt.classList.toggle('d-none', isUserLoggedIn);

        likeBtn.disabled = !isUserLoggedIn;
        dislikeBtn.disabled = !isUserLoggedIn;
    };

    // --- Gestionnaires d'événements ---

    const handleRating = async (type) => {
        if (!currentUser) {
            window.location.href = 'login.html';
            return;
        }

        const { data: existingRating } = await supabaseClient
            .from('seller_ratings')
            .select('id, rating_type')
            .eq('seller_id', sellerId)
            .eq('rater_id', currentUser.id)
            .single();

        if (existingRating && existingRating.rating_type === type) {
            await supabaseClient.from('seller_ratings').delete().match({ id: existingRating.id });
        } else {
            await supabaseClient.from('seller_ratings').upsert({
                seller_id: sellerId,
                rater_id: currentUser.id,
                rating_type: type
            }, { onConflict: 'seller_id, rater_id' });
        }

        const ratings = await fetchSellerRatings(sellerId);
        displayRatings(ratings.likes, ratings.dislikes, ratings.userRating);
    };

    const handleCommentSubmit = async (e) => {
        e.preventDefault();
        const content = document.getElementById('comment-content').value.trim();
        if (!content || !currentUser) {
            window.location.href = 'login.html';
            return;
        }

        reviewErrorEl.classList.add('d-none');

        const submitButton = e.target.querySelector('button');
        submitButton.disabled = true;
        const originalButtonText = submitButton.innerHTML;
        submitButton.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Publication...';

        const { error } = await supabaseClient
            .from('seller_reviews')
            .insert({ seller_id: sellerId, reviewer_id: currentUser.id, content: content });

        submitButton.disabled = false;
        submitButton.innerHTML = originalButtonText;

        if (error) {
            reviewErrorEl.textContent = 'Erreur : ' + (error.message.includes('duplicate key') ? 'Vous avez déjà laissé un avis.' : error.message);
            reviewErrorEl.classList.remove('d-none');
            console.error('Erreur de publication du commentaire:', error);
        } else {
            commentForm.reset();
            await loadAndDisplayReviews();
        }
    };

    const handleDeleteComment = async (event) => {
        const button = event.target.closest('.delete-comment-btn');
        const commentId = button.dataset.id;
        if (!commentId || !currentUser) return;

        if (window.confirm("Voulez-vous vraiment supprimer ce commentaire ?")) {
            const { error } = await supabaseClient
                .from('seller_reviews')
                .update({ is_deleted: true })
                .eq('id', commentId);

            if (error) {
                console.error("Erreur lors de la suppression du commentaire :", error);
                reviewErrorEl.textContent = "Impossible de supprimer le commentaire. Erreur : " + error.message;
                reviewErrorEl.classList.remove('d-none');
            } else {
                await loadAndDisplayReviews();
                reviewErrorEl.classList.add('d-none');
            }
        }
    };

    const loadAndDisplayReviews = async () => {
        const reviewsRes = await fetchSellerReviews(sellerId);
        displayReviews(reviewsRes.reviews);
    };

    const attachDeleteEventListeners = () => {
        document.querySelectorAll('.delete-comment-btn').forEach(button => {
            button.removeEventListener('click', handleDeleteComment);
            button.addEventListener('click', handleDeleteComment);
        });
    };

    // --- Lancement initial ---

    const initializePage = async () => {
        const [profileRes, reviewsRes, ratingsRes] = await Promise.all([
            fetchSellerProfile(sellerId),
            fetchSellerReviews(sellerId),
            fetchSellerRatings(sellerId)
        ]);

        displaySellerProfile(profileRes.profile);
        displayRatings(ratingsRes.likes, ratingsRes.dislikes, ratingsRes.userRating);
        displayReviews(reviewsRes.reviews);
        updateAuthStateUI(currentUser);

        loadingEl.style.display = 'none';
        profileContentEl.classList.remove('d-none');

        likeBtn.addEventListener('click', () => handleRating('like'));
        dislikeBtn.addEventListener('click', () => handleRating('dislike'));
        commentForm.addEventListener('submit', handleCommentSubmit);
    };

    initializePage();
});
