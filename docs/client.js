const search = document.querySelector('input[type=search]');
if (search) {
    search.parentElement.hidden = false;
    function filter() {
        const term = search.value.trim().toLowerCase();
        let count = 0;
        for (const section of document.querySelectorAll('.module')) {
            for (const entry of section.querySelectorAll('.entry')) {
                entry.hidden = !entry.textContent.toLowerCase().includes(term);
                if (!entry.hidden) count++;
            }
            section.hidden = !section.querySelector('.entry:not([hidden])');
        }
        document.getElementById('results').textContent = term
            ? count
                ? count + ' matching ' + (count === 1 ? 'entry' : 'entries')
                : 'No matches. Try a different name.'
            : '';
    }
    search.addEventListener('input', filter);
    filter();
    document.querySelector('aside').addEventListener('click', () => {
        search.value = '';
        filter();
    });
}
if (navigator.clipboard)
    for (const block of document.querySelectorAll('pre')) {
        const button = document.createElement('button');
        button.textContent = 'Copy';
        button.onclick = async () => {
            try {
                await navigator.clipboard.writeText(
                    block.querySelector('code').textContent,
                );
                button.textContent = 'Copied';
            } catch {
                button.textContent = 'Select manually';
            }
            setTimeout(() => (button.textContent = 'Copy'), 2000);
        };
        block.before(button);
    }
