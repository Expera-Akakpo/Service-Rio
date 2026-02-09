const normalizeFileName = (fileName) => {
    const extension = fileName.split('.').pop().toLowerCase();
    const name = fileName.replace(`.${extension}`, '').toLowerCase()
        .replace(/[áàâãäå]/g, 'a')
        .replace(/[éèêë]/g, 'e')
        .replace(/[íìîï]/g, 'i')
        .replace(/[óòôõö]/g, 'o')
        .replace(/[úùûü]/g, 'u')
        .replace(/[^a-z0-9]/g, '-') // Remplacer non-alphanum par -
        .replace(/-+/g, '-') // Supprimer doubles -
        .replace(/^-|-$/g, ''); // Supprimer - début/fin
    return `${name}.${extension}`;
};

const businessForm = document.getElementById('business-register-form');

if (businessForm) {
    businessForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        showLoading('loading-message');
        document.getElementById('error-message').textContent = '';
        document.getElementById('success-message').textContent = '';

        // Récupération des valeurs du formulaire
        const companyName = document.getElementById('company-name').value;
        const regNumber = document.getElementById('registration-number').value;
        const address = document.getElementById('full-address').value;
        const sector = document.getElementById('activity-sector').value;
        const description = document.getElementById('company-description').value;
        const repName = document.getElementById('representative-name').value;
        const repRole = document.getElementById('representative-role').value;
        const phone = document.getElementById('phone-number').value;
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const logo = document.getElementById('logo').files[0];

        // --- Validation simple (à renforcer si besoin) ---
        let isValid = true;
        if (!companyName.trim()) {
            document.getElementById('company-name-error').textContent = 'Le nom est requis.';
            isValid = false;
        }
        // ... Ajouter des validations pour chaque champ requis ...
        if (!email.trim()) {
            document.getElementById('email-error').textContent = 'L\'email est requis.';
            isValid = false;
        }
        if (!password.trim()) {
            document.getElementById('password-error').textContent = 'Le mot de passe est requis.';
            isValid = false;
        }

        if (!isValid) {
            hideLoading('loading-message');
            return;
        }

        // 1. Création de l'utilisateur dans Supabase Auth
        const { data: userData, error: authError } = await supabaseClient.auth.signUp({
            email,
            password,
            options: {
                data: {
                    full_name: repName, // Stocke le nom du représentant dans les métadonnées
                    is_business: true // Indicateur pour savoir que c'est un compte entreprise
                }
            }
        });

        if (authError) {
            document.getElementById('error-message').textContent = "Erreur d'authentification : " + authError.message;
            hideLoading('loading-message');
            return;
        }
        
        if (!userData.user) {
             document.getElementById('error-message').textContent = "L'utilisateur existe déjà ou une erreur s'est produite.";
             hideLoading('loading-message');
             return;
        }


        // 2. Upload du logo (si fourni)
        let logoUrl = null;
        if (logo) {
            if (logo.size > 2000 * 1024) { // Limite de 2 Mo
                document.getElementById('logo-error').textContent = 'Le logo ne doit pas dépasser 50 Ko.';
                hideLoading('loading-message');
                return; // Optionnel: on pourrait aussi supprimer l'utilisateur créé
            }
            if (!logo.type.startsWith('image/')) {
                 document.getElementById('logo-error').textContent = 'Le fichier doit être une image.';
                 hideLoading('loading-message');
                 return;
            }

            const normalizedName = normalizeFileName(logo.name);
            const userId = userData.user.id;
            const filePath = `public/business-logos/${userId}/${Date.now()}_${normalizedName}`;

            const { error: uploadError } = await supabaseClient.storage
                .from('user-files') // Assurez-vous que ce bucket existe et est accessible
                .upload(filePath, logo, { contentType: logo.type });

            if (uploadError) {
                document.getElementById('error-message').textContent = "Erreur lors de l'upload du logo : " + uploadError.message;
                hideLoading('loading-message');
                return;
            }
            logoUrl = supabaseClient.storage.from('user-files').getPublicUrl(filePath).data.publicUrl;
        }

        // 3. Insertion des données dans la table 'businesses'
        const { error: profileError } = await supabaseClient.from('businesses').insert({
            id: userData.user.id, // Lie le profil à l'utilisateur authentifié
            company_name: companyName,
            registration_number: regNumber,
            full_address: address,
            activity_sector: sector,
            company_description: description,
            representative_name: repName,
            representative_role: repRole,
            professional_email: email,
            phone_number: phone,
            logo_url: logoUrl
        });

        if (profileError) {
            document.getElementById('error-message').textContent = "Erreur lors de la création du profil entreprise : " + profileError.message;
            hideLoading('loading-message');
            return;
        }

        // Succès
        document.getElementById('success-message').textContent = 'Compte entreprise créé avec succès ! Vous serez redirigé vers la page de connexion.';
        businessForm.reset();
        hideLoading('loading-message');

        setTimeout(() => {
            window.location.href = 'login.html';
        }, 3000);
    });
    
    // Icône d’œil pour le mot de passe
    document.getElementById('toggle-password').addEventListener('click', () => {
        const passwordInput = document.getElementById('password');
        const toggleIcon = document.getElementById('toggle-password');
        if (passwordInput.type === 'password') {
            passwordInput.type = 'text';
            toggleIcon.classList.remove('fa-eye');
            toggleIcon.classList.add('fa-eye-slash');
        } else {
            passwordInput.type = 'password';
            toggleIcon.classList.remove('fa-eye-slash');
            toggleIcon.classList.add('fa-eye');
        }
    });
}