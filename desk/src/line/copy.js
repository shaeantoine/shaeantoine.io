/**
 * THE LINE'S OWN WORDS — DRAFT, FOR SHAE TO EDIT.
 *
 * Each card on the phone is a short paragraph of plain, full sentences in
 * Shae's voice, with a quiet role · date line under it (Shae, 2026-11-26: "write
 * in full sentences… remove essentially all of the detail except for the full
 * prose"). The Amazon paragraph is Shae's own words; the rest are drafts in the
 * same style, built from Shae's notes (2026-11-27) and facts already in the
 * desk's copy — the source is noted on each. The company is named in the paragraph, so the quiet line under
 * it carries only the role and the dates (no detail said twice). No line may
 * tell a finger to click, press Esc, or look at furniture that isn't there
 * (stories.test.js), and every character must be one Shae Hand has — it has no
 * "%" or "$", so "per cent" is spelled out (font.test.js).
 */

/** "Role · dates": the quiet line under a card. */
const meta = (role, dates) => [role, dates].filter(Boolean).join(' · ');

export const LINE_COPY = Object.freeze({
    /** The tab's title, and the name the line comes out of on the first screen. */
    title: 'Shae McKenna',
    name: 'Shae McKenna',

    stories: Object.freeze({
        // Shae's own words (2026-11-26).
        amazon: Object.freeze({
            prose: 'My first corporate job was working at Amazon. I was interning to help the retail team sell more toys. I rocked up on my first day in a full suit. I quickly realized that was not the done thing. But I ended up loving it.',
            meta: meta('Growth intern', 'Dec 2022 – Feb 2023'), // works/work.js amazon
            alt: 'A mirror selfie in a lift: Shae in a full suit and tie, a lanyard round their neck.'
        }),
        // Shae's own account (2026-11-27), rewritten at their request the same day: "as though a great
        // writer like Dostoyevsky could have written it (without making it too pompous)". Same facts.
        'apple-intern': Object.freeze({
            prose: 'I joined Apple as a software engineering intern. I wasn’t a computer science student, and I was petrified. For the first couple of weeks I waited, every day, to be found out. And yet, somewhere in the middle of all that fear, I fell in love with making things. The freedom I was given was the hardest part, and it was also what opened my eyes to a career in technology.',
            meta: meta(null, 'Feb – Aug 2023'), // the role is in the paragraph
            alt: 'Shae’s first day: a thumbs-up from a desk chair, in front of a monitor and a laptop.'
        }),
        // Shae's notes (2026-11-27), rewritten the same way ("presenting" only once); the photo's own
        // banner ("AI Accelerator Program 2023").
        trophy: Object.freeze({
            prose: 'In 2023 I took part in the hackathon at SafetyCulture’s AI Accelerator Program. The task was to find a problem and build something for it before time ran out, and I have rarely been so happy to be in such a hurry. Then I stood in front of the entire company to show it, and that was the sweetest part of all.',
            meta: null,
            alt: 'The hackathon champions on stage in hi-vis vests, under a screen reading “AI Accelerator Program 2023”.'
        }),
        // Shae's notes (2026-11-27); works/work.js deloitte ("my third internship").
        deloitte: Object.freeze({
            prose: 'Deloitte was my third internship, and the most intense. It’s where I learned what hard work really is: work under constant pressure. I also got to use GANs for the first time, which was awesome.',
            meta: meta('Quantitative analyst intern', 'Dec 2023 – Feb 2024'),
            alt: 'A selfie with two others in suits, in front of a wall of sponsors’ logos.'
        }),
        // Shae's notes (2026-11-27); box/copy.js PRINTS.stanford.
        stanford: Object.freeze({
            prose: 'In 2024 I travelled to Stanford to pitch to panels of investors. I met so many interesting people in investment and engineering, and lots of Stanford students. It was one of the best trips I took during university.',
            meta: null
        }),
        // works/work.js inspireTomorrow; box/copy.js ITE.
        ite: Object.freeze({
            prose: 'I never planned to work at a non-profit, but after meeting Phoebe, our CEO, I knew I had to help. Inspire Tomorrow breaks down the barriers that stop Australian students getting to university, especially the financial ones. As CTO I looked after almost everything technical, and my favourite project was our scholarship database. We started with no money and no team. By the time I left, we had funding from AWS, a team that included engineers, and Phoebe had made Forbes’ 30 Under 30.',
            meta: meta('Chief technology officer', 'Feb – Dec 2024')
        }),
        // works/work.js nextGen; box/copy.js MEMOS (both clippings).
        memos: Object.freeze({
            prose: 'At NextGen Ventures, I loved finding the people and ideas that everyone else had passed over, and if a deal got too popular, I usually lost interest. I led the firm’s first two investments, in Pura Link and Fluency. Since then, Pura Link has raised a round led by Peak XV, and Fluency is backed by Accel and DST Global.',
            meta: meta('Investment principal', 'Jan 2024 – Jan 2025'),
            alt: 'A group photo of seven, smiling and making hand signs, in front of an office window.'
        }),
        // Shae's notes (2026-11-27): Dalyell Scholars; teams for P vs NP and the triangulations, Shae
        // supervising Paging Dr. AI. Facts otherwise from works/academia.js and paper/copy.js PAPERS.
        research: Object.freeze({
            prose: 'All of my research at university was part of the Dalyell Scholars program. I was on the team that reviewed the state of P vs NP. On another, I ran simulations that bounded the space of triangulations to within 94 per cent of theory. Paging Dr. AI was different: there, I supervised the team, looking at how AI should be used in medical education.',
            meta: meta(null, '2022 – 2024'),
            alt: 'The research group: about thirty people, many making peace signs, under paper lanterns.'
        }),
        // bench/copy.js TAG_BACK, TAG_LINE; the parts are the ones in the photo (an AD8232 board and a
        // Teensy on a breadboard); SCOPE_NOTE (the cursor becomes a finger).
        eeg: Object.freeze({
            prose: 'At university I worked with physicists on an EEG project that predicted eye movement from brain signals. I thought I could rebuild it on my own, so I built this board: an AD8232 to pick up the signals from the electrodes, and a Teensy microcontroller to read them. Then I made it harder: the classifier had to run on the board itself. Drag your finger across the trace below, and it will stand in for your eyes.',
            meta: null,
            alt: 'The board: a red AD8232 heart-monitor module and a green Teensy microcontroller on a white breadboard, with electrode leads and two sticky electrode pads beside it.'
        }),
        // bench/copy.js PHONE_NOTE_TEXT, PHONE_SCREEN_LINE, OS ("LineageOS · built by Shae",
        // "the idea, sketched — not a shipped feature"); the photo is Shae's phone.
        phone: Object.freeze({
            prose: 'I wanted to rely on my phone less, so I built my own version of Android. I took LineageOS and extended it to collect my own data at the kernel, then sketched an assistant that holds everything until I’m ready for it: the dumb-phone movement, plus AI. Above is the phone I built it for. I still believe in the idea, and you can try the sketch below.',
            meta: null,
            alt: 'Shae’s phone in their hand, the lock screen showing 10:08, with a line of colour down each edge of the cracked screen.'
        }),
        // Shae's notes (2026-11-27): the NDA line, merged from two; badge/copy.js BACK_TEXT; works/work.js appleEngineer.
        apple: Object.freeze({
            prose: 'I never expected to be a software engineer. In 2025 I came back to Apple to learn how to make things people love. Though I’m under an NDA, I can say this much: I’ve learnt a great deal here, in engineering and otherwise.',
            meta: meta('Software engineer', '2025 –'),
            alt: 'A team offsite: about fifteen people crowded together, cheering, in front of a blue “Welcome to” banner.'
        }),
        // Shae's notes (2026-11-27): the aim (ML training and inference on tiny devices, still the dream),
        // and, in Shae's words, what the work did: the probability-distributions extension let people train
        // reinforcement learning models on Macs, and later work brought MLX closer to NumPy and PyTorch.
        // The pull requests, on github.com/ml-explore/mlx: #2618 (mlx.distributions, Sep 2025) and #4561
        // (bare-ellipsis __setitem__, merged 1 Oct 2026).
        mlx: Object.freeze({
            prose: 'I want to make training and running machine learning models possible on tiny devices. It’s still my dream, and my work on MLX, Apple’s machine learning framework, was my contribution to that effort. My extension for probability distributions let you train reinforcement learning models on a Mac, and my later changes brought MLX closer to parity with NumPy and PyTorch.',
            meta: meta('Open source', '2025 –'),
            alt: 'At work: headphones on, facing two monitors full of code.'
        })
    }),

    /** The phone, sketched (its own words are the bench's OS copy). */
    phone: Object.freeze({
        unlock: 'tap to unlock',
        home: 'home',
        label: 'Shae’s phone, sketched'
    }),

    /** The final screen: the stories along a thread under the portrait. */
    trail: Object.freeze({
        label: 'The stories, in order',
        go: 'go back',
        goTo: (name) => `Go back to ${name}`,
        heading: 'The stories, and how to reach me'
    })
});
