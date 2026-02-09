// Ce code doit être placé dans votre fichier : abonnement.js

document.addEventListener('DOMContentLoaded', async () => {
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
});

// main

const plans = {
    monthly: { name: "Abonnement Mensuel", price: "1.00", duration_months: 1 },
    quarterly: { name: "Abonnement Trimestriel", price: "2.80", duration_months: 3 },
    yearly: { name: "Abonnement Annuel", price: "11.00", duration_months: 12 }
};

let currentUser = null;

// Vérifier l'utilisateur au chargement de la page
supabaseClient.auth.getUser().then(({ data: { user } }) => {
    if (user) {
        currentUser = user;
    }
});
supabaseClient.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user ?? null;
});


/**
 * Sauvegarde l'abonnement dans la base de données Supabase après un paiement réussi.
 * @param {string} planKey - La clé du plan (ex: 'monthly').
 * @param {string} orderID - L'ID de la transaction retourné par PayPal.
 */
async function saveSubscriptionToSupabase(planKey, orderID) {
    if (!currentUser) {
        console.error("Utilisateur non connecté. Impossible de sauvegarder l'abonnement.");
        return { error: { message: "Utilisateur non connecté." } };
    }

    const plan = plans[planKey];
    const startDate = new Date();
    const endDate = new Date(startDate);
    endDate.setMonth(startDate.getMonth() + plan.duration_months);

    const subscriptionData = {
        user_id: currentUser.id,
        plan_type: planKey,
        start_date: startDate.toISOString(),
        end_date: endDate.toISOString(),
        paypal_order_id: orderID
    };

    // Insérer les données dans la table 'subscriptions'
    const { error } = await supabaseClient
        .from('subscriptions')
        .insert(subscriptionData);

    return { error };
}

/**
 * Gère le clic sur le bouton "S'abonner".
 * Affiche les boutons PayPal pour le plan sélectionné.
 * @param {string} planKey - Le type de plan choisi ('monthly', 'quarterly', 'yearly').
 */
function subscribe(planKey) {
    // 1. Vérifier si l'utilisateur est connecté
    if (!currentUser) {
        alert("Veuillez vous connecter pour vous abonner.");
        window.location.href = 'login.html'; // Redirige vers la page de connexion
        return;
    }

    // 2. Cacher tous les autres conteneurs de boutons et en afficher un seul
    Object.keys(plans).forEach(key => {
        const container = document.getElementById(`paypal-button-container-${key}`);
        if (key === planKey) {
            container.style.display = 'block'; // Affiche le bon conteneur
            container.innerHTML = ''; // Vide le conteneur pour éviter les doublons
        } else {
            container.style.display = 'none'; // Cache les autres
        }
    });

    const selectedPlan = plans[planKey];
    const containerID = `#paypal-button-container-${planKey}`;
    const feedbackDiv = document.getElementById(`feedback-${planKey}`);

    // 3. Rendu des boutons PayPal
    paypal.Buttons({
        // 4. Créer la commande
        createOrder: function(data, actions) {
            return actions.order.create({
                purchase_units: [{
                    description: selectedPlan.name,
                    amount: {
                        value: selectedPlan.price,
                        currency_code: 'USD'
                    }
                }]
            });
        },

        // 5. Approuver la commande (le paiement a réussi)
        onApprove: function(data, actions) {
            return actions.order.capture().then(async function(details) {
                feedbackDiv.innerHTML = `<span style="color: green;"><em style="font-family: small">Paiement réussi ! Mise à jour de votre compte...</em></span>`;
                
                // Sauvegarder dans Supabase
                const { error } = await saveSubscriptionToSupabase(planKey, data.orderID);

                if (error) {
                    feedbackDiv.innerHTML = `<span style="color: red;">Erreur lors de la sauvegarde : ${error.message}</span>`;
                } else {
                    feedbackDiv.innerHTML = `<span style="color: green;"><em style="font-family: small">Abonnement activé avec succès !</em></span>`;
                    // Optionnel : rediriger vers une page de profil ou de remerciement
                    // setTimeout(() => { window.location.href = 'profile.html'; }, 2000);
                }
            });
        },

        // 6. Gérer les erreurs
        onError: function(err) {
            console.error('Erreur de paiement PayPal:', err);
            feedbackDiv.innerHTML = `<span style="color: red;"><em style="font-family: small">Une erreur est survenue durant le paiement.</em></span>`;
        },

        // 7. Gérer l'annulation
        onCancel: function(data) {
            console.log('Paiement annulé:', data);
            feedbackDiv.innerHTML = `<span style="color: orange;"><em style="font-family: small">Le paiement a été annulé.</em></span>`;
        }
    }).render(containerID);
}