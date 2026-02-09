document.addEventListener('DOMContentLoaded', async () => {
    // Elements de la page
    const blogContainer = document.getElementById('blog-container');
    const authSection = document.getElementById('auth-section');
    
    // NOUVEAU: Elements pour la modification du profil
    const editProfileBtn = document.getElementById('edit-profile-btn');
    const editProfileModal = new bootstrap.Modal(document.getElementById('editProfileModal'));
    const editProfileForm = document.getElementById('edit-profile-form');
    const simpleProfileFields = document.getElementById('simple-profile-fields');
    const businessProfileFields = document.getElementById('business-profile-fields');
    const editLoading = document.getElementById('edit-loading');
    const editSuccess = document.getElementById('edit-success');
    const editError = document.getElementById('edit-error');

    // --- AJOUTEZ CECI ICI ---
    let currentView = 'grid'; // État par défaut
    let allUserProducts = []; // Pour stocker les données et basculer sans recharger la BDD

    let isSubscriptionActive = false;

    blogContainer.innerHTML = '<div style="text-align: center; color: #6c757d; font-size: 1.2rem; margin: 20px;">Chargement en cours...</div>';

    // Vérifier utilisateur connecté
    const user = await getCurrentUser();
    if (!user) {
        console.warn('Utilisateur non connecté, redirection vers login.html');
        window.location.href = 'login.html';
        return;
    }

    // --- GESTION DU TEMPS RESTANT ---
    const toggleTime = document.getElementById('toggle-subscription-time');
    const timeSection = document.querySelector('._time');
    if (toggleTime && timeSection) {
        toggleTime.addEventListener('change', (e) => {
            timeSection.style.display = e.target.checked ? 'block' : 'none';
        });
    }

    // --- GESTION VUE GRILLE / LISTE ---
    const btnGrid = document.getElementById('view-grid');
    const btnList = document.getElementById('view-list');

    if (btnGrid && btnList) {
        btnGrid.addEventListener('click', () => {
            currentView = 'grid';
            btnGrid.classList.add('active');
            btnList.classList.remove('active');
            renderUserProducts(allUserProducts);
        });

        btnList.addEventListener('click', () => {
            currentView = 'list';
            btnList.classList.add('active');
            btnGrid.classList.remove('active');
            renderUserProducts(allUserProducts);
        });
    }

    // --- LOGIQUE UNIFIÉE DE CHARGEMENT DE PROFIL ---
    let profileData = {};
    let isBusiness = false;
    let originalProfile = {}; // Pour stocker les données originales

    const loadProfile = async () => {
        // 1. Essayer de charger depuis la table 'businesses'
        const { data: businessProfile, error: businessError } = await supabaseClient
            .from('businesses')
            .select('company_name, professional_email, logo_url')
            .eq('id', user.id)
            .single();

        if (businessProfile) {
            isBusiness = true;
            originalProfile = businessProfile; // Sauvegarde
            profileData = {
                name: businessProfile.company_name,
                email: businessProfile.professional_email,
                photo: businessProfile.logo_url,
                navName: businessProfile.company_name
            };
            console.log('Profil entreprise chargé:', profileData);
        } else {
            // 2. Sinon, charger depuis la table 'profiles'
            const { data: simpleProfile, error: simpleProfileError } = await supabaseClient
                .from('profiles')
                .select('first_name, last_name, photo, email')
                .eq('id', user.id)
                .single();

            if (simpleProfile) {
                isBusiness = false;
                originalProfile = simpleProfile; // Sauvegarde
                const fullName = `${simpleProfile.first_name || ''} ${simpleProfile.last_name || ''}`.trim();
                profileData = {
                    name: fullName,
                    firstName: simpleProfile.first_name,
                    lastName: simpleProfile.last_name,
                    email: simpleProfile.email,
                    photo: simpleProfile.photo,
                    navName: fullName
                };
                console.log('Profil simple chargé:', profileData);
            } else {
                console.error('Aucun profil trouvé pour l\'utilisateur:', user.id, businessError, simpleProfileError);
                document.getElementById('profile-name').textContent = 'Profil introuvable';
                authSection.innerHTML = '<a href="login.html" class="auth-btn nav-link">Connexion</a>';
                blogContainer.innerHTML = '<p style="color: red;">Impossible de charger les informations du profil.</p>';
                return;
            }
        }
        updateProfileUI();
    };
    
    const updateProfileUI = () => {
        // Remplir la barre de navigation
        authSection.innerHTML = `
            <div class="user-profile">
                <div class="d-flex justify-content-center align-items-center">
                    <img src="${profileData.photo || 'https://via.placeholder.com/30'}" alt="Photo de profil">
                    &nbsp;<span>${profileData.navName}</span>
                </div>
                <a href="#" class="logout-btn nav-link" id="logout-btn">Déconnexion</a>
            </div>
        `;
        document.getElementById('logout-btn').addEventListener('click', (e) => {
            e.preventDefault();
            logout();
        });

        // Remplir la section profil principale
        document.getElementById('profile-name').textContent = profileData.name;
        document.getElementById('profile-email').textContent = profileData.email;
        document.getElementById('profile-photo').src = profileData.photo || 'https://via.placeholder.com/120';
        document.getElementById('profile-photo').alt = `Logo de ${profileData.name}`;
    };


    const loadSubscriptionStatus = async () => {
    // ... (le début de la fonction reste identique)
    const statusElement = document.querySelector('.subscription-status');
    const timeLeftElement = document.getElementById('subscription-time-left');

    const { data: subscriptions, error } = await supabaseClient
        .from('subscriptions')
        .select('end_date')
        .eq('user_id', user.id)
        .gt('end_date', new Date().toISOString())
        .order('end_date', { ascending: false })
        .limit(1);

    if (error) {
        console.error("Erreur lors de la récupération de l'abonnement:", error);
        isSubscriptionActive = false; // <-- Assurez-vous qu'elle est fausse en cas d'erreur
        return;
    }

    if (subscriptions && subscriptions.length > 0) {
        const endDate = new Date(subscriptions[0].end_date);
        const now = new Date();
        const diff = endDate.getTime() - now.getTime();

        if (diff > 0) {
            isSubscriptionActive = true; // <-- MISE À JOUR DE LA VARIABLE
            statusElement.textContent = 'Actif';
            statusElement.classList.add('active');
            statusElement.classList.remove('inactive');

            const days = Math.floor(diff / (1000 * 60 * 60 * 24));
            const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
            
            timeLeftElement.textContent = `${days}j ${hours}h ${minutes}m`;

        } else {
            isSubscriptionActive = false; // <-- MISE À JOUR DE LA VARIABLE
            statusElement.textContent = 'Inactif';
            statusElement.classList.add('inactive');
            statusElement.classList.remove('active');
            timeLeftElement.textContent = 'Expiré';
        }
    } else {
        isSubscriptionActive = false; // <-- MISE À JOUR DE LA VARIABLE
        statusElement.textContent = 'Inactif';
        statusElement.classList.add('inactive');
        statusElement.classList.remove('active');
        timeLeftElement.textContent = 'Aucun';
    }
};

/**
 * Vérifie si l'utilisateur est une entreprise sans abonnement
 * et désactive le bouton "Espace vendeur" si nécessaire.
 */
const manageVendorSpaceButton = () => {
    // On utilise les variables 'isBusiness' et 'isSubscriptionActive'
    // qui ont été mises à jour par les fonctions précédentes.
    if (isBusiness && !isSubscriptionActive) {
        const addProductBtn = document.getElementById('add-product-btn');
        
        // Ajoute le style visuel de désactivation
        addProductBtn.classList.add('disabled-link');
        addProductBtn.classList.remove('btn-outline-primary'); // Enlève la couleur d'origine
        
        // Change le titre pour informer l'utilisateur
        addProductBtn.title = "Abonnement requis pour publier";

        // Ajoute un écouteur d'événement pour bloquer le clic
        addProductBtn.addEventListener('click', (e) => {
            // Empêche la navigation vers form.html
            e.preventDefault();
            // Affiche un message à l'utilisateur
            alert("Vous devez avoir un abonnement actif pour accéder à l'espace vendeur. Veuillez vous abonner.");
            // Optionnel : rediriger vers la page d'abonnement
            // window.location.href = 'abonnement.html';
        });
    }
    // Si l'utilisateur est un particulier ou une entreprise avec abonnement,
    // le bouton reste normal et fonctionnel.
};



    await loadProfile();
    await loadSubscriptionStatus();
    manageVendorSpaceButton();


    // --- NOUVEAU: GESTION DE LA MODIFICATION DU PROFIL ---
    editProfileBtn.addEventListener('click', () => {
        // Cacher les messages
        editError.style.display = 'none';
        editSuccess.style.display = 'none';
        editLoading.style.display = 'none';

        // Remplir le formulaire avec les données actuelles
        if (isBusiness) {
            simpleProfileFields.style.display = 'none';
            businessProfileFields.style.display = 'block';
            document.getElementById('edit-company-name').value = profileData.name;
        } else {
            simpleProfileFields.style.display = 'block';
            businessProfileFields.style.display = 'none';
            document.getElementById('edit-first-name').value = profileData.firstName || '';
            document.getElementById('edit-last-name').value = profileData.lastName || '';
        }
        document.getElementById('edit-email').value = profileData.email;
        document.getElementById('edit-photo-url').value = profileData.photo || '';

        editProfileModal.show();
    });

    editProfileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        editLoading.style.display = 'block';
        editError.style.display = 'none';
        editSuccess.style.display = 'none';
        document.getElementById('save-profile-btn').disabled = true;

        let updateData = {};
        let tableName = '';

        if (isBusiness) {
            tableName = 'businesses';
            updateData = {
                company_name: document.getElementById('edit-company-name').value,
                professional_email: document.getElementById('edit-email').value,
                logo_url: document.getElementById('edit-photo-url').value
            };
        } else {
            tableName = 'profiles';
            updateData = {
                first_name: document.getElementById('edit-first-name').value,
                last_name: document.getElementById('edit-last-name').value,
                email: document.getElementById('edit-email').value,
                photo: document.getElementById('edit-photo-url').value
            };
        }

        const { error } = await supabaseClient
            .from(tableName)
            .update(updateData)
            .eq('id', user.id);

        editLoading.style.display = 'none';
        document.getElementById('save-profile-btn').disabled = false;

        if (error) {
            console.error('Erreur de mise à jour du profil:', error);
            editError.textContent = `Erreur: ${error.message}`;
            editError.style.display = 'block';
        } else {
            editSuccess.style.display = 'block';
            // Recharger les données du profil et mettre à jour l'UI
            await loadProfile();
            setTimeout(() => {
                editProfileModal.hide();
            }, 1500); // Fermer la modale après 1.5s
        }
    });


    // --- Le reste du script pour charger les produits reste identique ---
    console.log('Chargement des produits pour user_id:', user.id);
    const { data: products, error: productsError } = await supabaseClient
        .from('products')
        .select('id, name, type, sub_type, price, description, cities, media, media_types, created_at, contact_whatsapp, contact_email, user_id')
        .eq('user_id', user.id)
        .eq('is_deleted', 'non')
        .order('created_at', { ascending: false });

    if (productsError) {
        console.error('Erreur lors du chargement des produits:', productsError);
        blogContainer.innerHTML = '<p style="color: red;">Erreur lors du chargement des produits : ' + productsError.message + '</p>';
        return;
    }

    if (!products || products.length === 0) {
        console.log('Aucun produit trouvé avec is_deleted = "non"');
        blogContainer.innerHTML = '<p class="text-center aucun-produit">Aucun produit publié.</p>';
        return;
    }
    
    // Charger les likes (cette partie reste inchangée)
    const { data: likes, error: likesError } = await supabaseClient
        .from('likes')
        .select('product_id, user_id');

    if (likesError) {
        console.error('Erreur lors du chargement des likes:', likesError);
        blogContainer.innerHTML = '<p style="color: red;">Erreur lors du chargement des likes.</p>';
        return;
    }

    const likesCount = likes.reduce((acc, like) => {
        acc[like.product_id] = (acc[like.product_id] || 0) + 1;
        return acc;
    }, {});

    const userLikes = new Set(likes.filter(like => like.user_id === user.id).map(like => like.product_id));

    const enrichedProducts = products.map(product => ({
        ...product,
        likes: likesCount[product.id] || 0,
        isLiked: userLikes.has(product.id)
    }));

    blogContainer.innerHTML = '';

   const renderUserProducts = (productsToRender) => {
        allUserProducts = productsToRender; // On garde en mémoire pour les bascules de vue
        blogContainer.innerHTML = '';
        
        // On change la classe du conteneur selon la vue
        blogContainer.className = currentView === 'grid' ? 'row g-3' : 'list-view-mode';

        productsToRender.forEach((product) => {
            const citiesText = product.cities.join(', ');
            const createdAt = new Date(product.created_at).toLocaleDateString('fr-FR');
            const authorName = profileData.name;
            const authorPic = profileData.photo || 'https://via.placeholder.com/30';

            const card = document.createElement('div');
            // Gestion de la largeur : Grille (col-lg-3) vs Liste (col-12)
            card.className = currentView === 'grid' ? 'col-lg-3 col-md-6 col-sm-12' : 'col-12 mb-3';
            
            // On construit la carte différemment si c'est une liste
            card.innerHTML = `
                <div class="blog-card ${currentView === 'list' ? 'd-flex flex-row align-items-center' : ''}">
                    <div class="${currentView === 'list' ? 'col-4 col-md-3' : ''}" style="overflow:hidden; border-radius: 8px 0 0 8px;">
                        <div id="carousel-${product.id}" class="carousel slide" data-bs-ride="carousel">
                            <div class="carousel-inner">
                                ${product.media.map((item, i) => `
                                    <div class="carousel-item ${i === 0 ? 'active' : ''}">
                                        ${product.media_types[i] === 'video' ? 
                                            `<video src="${item}" muted loop playsinline style="height:150px; width:100%; object-fit:cover;"></video>` : 
                                            `<img src="${item}" alt="${product.name}" style="height:150px; width:100%; object-fit:cover;">`}
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    </div>
                    <div class="card-body ${currentView === 'list' ? 'flex-grow-1' : ''}">
                        <div class="author-info d-flex justify-content-between align-items-center">
                            <a href="avisprofile.html?id=${product.user_id}" class="author-link text-decoration-none">
                                <img src="${authorPic}" class="author-pic">
                                <span class="author-name ms-1">${authorName}</span>
                            </a>
                            <span class="reactions ${product.isLiked ? 'liked' : ''}" id="reactions-${product.id}" style="cursor:pointer">
                                <i class="fas fa-heart"></i> <span class="like-count">${product.likes}</span>
                            </span>
                        </div>
                        <h5 class="product-name mt-2">${product.name}</h5>
                        <div class="d-flex justify-content-between align-items-center">
                            <span class="price text-primary fw-bold">${product.price}₱</span>
                            <span class="date small text-muted">${createdAt}</span>
                        </div>
                        
                        <div class="d-flex gap-2 mt-3">
                             <a href="product-detail.html?id=${product.id}" class="btn btn-outline-primary btn-sm flex-grow-1">Détails</a>
                             <button class="btn btn-outline-danger btn-sm delete-btn" data-id="${product.id}">
                                <i class="fas fa-trash"></i>
                             </button>
                        </div>
                    </div>
                </div>
            `;
            blogContainer.appendChild(card);

            // Ré-attacher l'événement Like
            const likeBtn = card.querySelector(`#reactions-${product.id}`);
            likeBtn.addEventListener('click', async () => {
                const isLiked = likeBtn.classList.contains('liked');
                const { error } = isLiked 
                    ? await supabaseClient.from('likes').delete().match({ user_id: user.id, product_id: product.id })
                    : await supabaseClient.from('likes').insert({ user_id: user.id, product_id: product.id });
                
                if (!error) {
                    likeBtn.classList.toggle('liked');
                    const count = likeBtn.querySelector('.like-count');
                    count.textContent = parseInt(count.textContent) + (isLiked ? -1 : 1);
                }
            });
        });

        // Ré-attacher les événements de suppression (important !)
        attachDeleteEvents();
    };

    // Fonction utilitaire pour la suppression
    const attachDeleteEvents = () => {
        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.onclick = () => {
                productIdToDelete = btn.dataset.id;
                document.getElementById('confirmMessage').style.display = 'block';
                document.getElementById('loadingMessage').style.display = 'none';
                document.getElementById('successMessage').style.display = 'none';
                deleteModal.show();
            };
        });
    };

    const deleteModal = new bootstrap.Modal(document.getElementById('deleteModal'));
    let productIdToDelete = null;

    document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            productIdToDelete = btn.dataset.id;
            document.getElementById('confirmMessage').style.display = 'block';
            document.getElementById('loadingMessage').style.display = 'none';
            document.getElementById('successMessage').style.display = 'none';
            deleteModal.show();
        });
    });

    document.getElementById('confirmDelete').addEventListener('click', async () => {
        if (!productIdToDelete) return;

        document.getElementById('confirmMessage').style.display = 'none';
        document.getElementById('loadingMessage').style.display = 'block';
        document.getElementById('confirmDelete').disabled = true;

        await supabaseClient.from('likes').delete().eq('product_id', productIdToDelete);
        const { error } = await supabaseClient.from('products').update({ is_deleted: 'oui' }).eq('id', productIdToDelete);

        document.getElementById('loadingMessage').style.display = 'none';

        if (error) {
            alert('Erreur lors de la suppression : ' + error.message);
        } else {
            document.getElementById('successMessage').style.display = 'block';
            document.querySelector(`.delete-btn[data-id="${productIdToDelete}"]`).closest('.col-lg-3').remove();
            setTimeout(() => deleteModal.hide(), 1000);
        }
        document.getElementById('confirmDelete').disabled = false;
    });

    // On appelle la nouvelle fonction pour afficher les produits
    renderUserProducts(enrichedProducts);

});
