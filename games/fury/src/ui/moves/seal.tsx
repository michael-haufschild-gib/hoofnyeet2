/** The four nail holes and split shoe frame the same page number as the book. */
export function ShoeSeal({ page }: { page: number }) {
  return (
    <span className="fury-shoe-seal" aria-hidden="true">
      <svg
        viewBox="0 0 84 88"
        fill="none"
        stroke="var(--ink)"
        strokeLinejoin="round"
      >
        <path
          fill="#e44548"
          strokeWidth="3.7"
          d="M22 53L8 83L25 78L32 86L43 65L53 86L61 77L79 82L63 54Z"
        />
        <path
          fill="#f49d23"
          strokeWidth="4"
          d="M42 3L50 9L61 6L65 16L76 20L75 31L81 39L75 48L76 59L65 62L60 73L50 70L41 76L32 70L20 72L17 63L7 59L8 49L2 40L9 31L7 19L19 16L23 6L33 9Z"
        />
        <circle cx="42" cy="39" r="29" fill="#11335d" strokeWidth="3" />
        <path
          stroke="#fff18a"
          strokeWidth="3"
          strokeLinecap="round"
          d="M12 25L14 21L23 19L27 11L33 13M40 9L42 8"
        />
        <path
          fill="#ffdf46"
          strokeWidth="2"
          d="M18 22L32 19L33 27L30 29C26 54 33 57 42 57Q59 57 54 29L51 27L52 19L66 22L65 31L63 32C68 61 57 68 42 68C23 68 16 55 21 32L18 31Z"
        />
        <path
          d="M25 26l2-1m30 0l2 1M29 56l2 3m22 0l2-3"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      <b>{String(page).padStart(2, '0')}</b>
    </span>
  );
}
