import { useId, useState } from 'react';
import { ChevronDown, Phone, MessageCircle } from 'lucide-react';
import './contact-us.css';

const CONTACTS = [
  { name: 'Prince Sir', role: 'Academic Support', number: '7310680106', initials: 'PS' },
  { name: 'Anushka Mam', role: 'Student Assistance', number: '9891238277', initials: 'AM' },
];

export default function ContactUs({ variant = 'student', className = '' }) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();

  return (
    <div className={`contact-us contact-us-${variant} ${className}${isOpen ? ' is-open' : ''}`}>
      <button
        type="button"
        className="contact-us-toggle"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span className="contact-us-toggle-icon">
          <Phone size={16} aria-hidden="true" />
        </span>
        <span className="contact-us-copy">
          <small>Need help?</small>
          <strong>Contact our team</strong>
        </span>
        <ChevronDown className="contact-us-chevron" size={14} aria-hidden="true" />
      </button>
      <div className="contact-us-panel" id={panelId} hidden={!isOpen}>
        <div className="contact-us-panel-header">
          <span className="contact-us-header-spark" aria-hidden="true">✦</span>
          <div className="contact-us-header-copy">
            <span className="contact-us-eyebrow">Hello! We're here</span>
            <strong>Choose who to reach</strong>
          </div>
          <span className="contact-us-status"><i /> Online</span>
        </div>
        <div className="contact-us-people">
          {CONTACTS.map(({ name, role, number, initials }) => (
            <div className="contact-us-person" key={number}>
              <span className="contact-us-avatar" aria-hidden="true">{initials}</span>
              <div className="contact-us-details">
                <strong className="contact-us-name">{name}</strong>
                <span className="contact-us-role">{role}</span>
              </div>
              <a className="contact-us-action contact-us-call" href={`tel:${number}`} aria-label={`Call ${name}`}>
                <Phone size={14} aria-hidden="true" />
              </a>
              <a
                className="contact-us-action contact-us-chat"
                href={`https://wa.me/91${number}`}
                target="_blank"
                rel="noreferrer"
                aria-label={`WhatsApp ${name}`}
              >
                <MessageCircle size={14} aria-hidden="true" />
              </a>
            </div>
          ))}
        </div>
        <span className="contact-us-number">Tap an icon to call or chat</span>
      </div>
    </div>
  );
}
