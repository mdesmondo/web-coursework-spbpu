// Общий скрипт интерфейса: выпадающее меню в шапке и кнопка «Наверх»
document.addEventListener("DOMContentLoaded", function () {
    // --- Выпадающее меню (три полоски) ---
    const menuToggle = document.getElementById("menu-toggle");
    const mainNav = document.getElementById("main-nav");

    if (menuToggle && mainNav) {
        function closeMenu() {
            mainNav.classList.remove("is-open");
            menuToggle.classList.remove("is-open");
            menuToggle.setAttribute("aria-expanded", "false");
            menuToggle.setAttribute("aria-label", "Открыть меню навигации");
        }

        function openMenu() {
            mainNav.classList.add("is-open");
            menuToggle.classList.add("is-open");
            menuToggle.setAttribute("aria-expanded", "true");
            menuToggle.setAttribute("aria-label", "Закрыть меню навигации");
        }

        menuToggle.addEventListener("click", function (event) {
            event.stopPropagation();
            if (mainNav.classList.contains("is-open")) {
                closeMenu();
            } else {
                openMenu();
            }
        });

        // Закрытие при клике вне меню
        document.addEventListener("click", function (event) {
            if (
                mainNav.classList.contains("is-open") &&
                !mainNav.contains(event.target) &&
                !menuToggle.contains(event.target)
            ) {
                closeMenu();
            }
        });

        // Закрытие по клавише Escape
        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && mainNav.classList.contains("is-open")) {
                closeMenu();
                menuToggle.focus();
            }
        });

        // Закрытие при выборе пункта меню
        mainNav.querySelectorAll("a").forEach(function (link) {
            link.addEventListener("click", closeMenu);
        });
    }

    // --- Кнопка «Наверх» ---
    const scrollTopBtn = document.getElementById("scroll-top-btn");

    if (scrollTopBtn) {
        const SHOW_OFFSET = 250;

        function toggleScrollTopBtn() {
            if (window.scrollY > SHOW_OFFSET) {
                scrollTopBtn.classList.add("is-visible");
            } else {
                scrollTopBtn.classList.remove("is-visible");
            }
        }

        window.addEventListener("scroll", toggleScrollTopBtn, { passive: true });
        toggleScrollTopBtn();

        scrollTopBtn.addEventListener("click", function () {
            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });
        });
    }
});
