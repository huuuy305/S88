import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Icon from '../../components/icon/Icon';
import FreeMmoToolsHub from '../../components/s88/FreeMmoToolsHub';
import SharedFreeToolsGallery from '../../components/s88/SharedFreeToolsGallery';

const ECOSYSTEM_CARDS = [
	{
		title: 'Dịch Vụ MXH',
		desc: 'Tăng tương tác TikTok, Facebook, IG, YouTube tự động',
		icon: 'AddShoppingCart',
		tone: 'is-crimson',
		path: '/new-order',
	},
	{
		title: 'Kho Tài Nguyên',
		desc: 'Via, Clone, BM Ads, Proxy & Mail giao file .TXT tức thì',
		icon: 'Inventory2',
		tone: 'is-cyan',
		path: '/resources',
	},
	{
		title: 'Phần Mềm & AI',
		desc: 'ChatGPT, Claude, Canva Pro & Key bản quyền bảo hành',
		icon: 'Memory',
		tone: 'is-gold',
		path: '/software',
	},
];

const FreeToolsPage = () => {
	const navigate = useNavigate();
	const [activeTab, setActiveTab] = useState<'web' | 'shared'>('web');
	const [sharedCount, setSharedCount] = useState<number>(6);

	return (
		<PageWrapper title='Tiện ích & Chia sẻ Tool MMO'>
			<SubHeader>
				<SubHeaderLeft>
					<div className='s88-ico-sq-40 is-crimson me-3'>
						<Icon icon='Handyman' />
					</div>
					<div>
						<div className='fw-bold fs-5'>Tiện ích MMO Miễn Phí</div>
						<div className='small text-muted'>
							Bộ công cụ xử lý nhanh trên trình duyệt &amp; Kho tài nguyên chia sẻ
							miễn phí
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<div className='s88-hub-bar'>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'web' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('web')}>
							<Icon icon='Bolt' size='sm' />
							<span>Công cụ Web (6)</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'shared' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('shared')}>
							<Icon icon='MenuBook' size='sm' />
							<span>Blog &amp; Kho Chia Sẻ ({sharedCount})</span>
						</button>
					</div>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{activeTab === 'web' ? (
					<FreeMmoToolsHub />
				) : (
					<SharedFreeToolsGallery onCountChange={setSharedCount} />
				)}

				{/* Subtle S88 Ecosystem Cross-Sell Bar */}
				<div className='s88-mmo-eco-wrap mt-4 mb-3'>
					<div className='s88-mmo-eco-head'>
						<span className='s88-mmo-eco-kicker'>HỆ SINH THÁI S88 SOCIAL MEDIA</span>
						<span className='small text-muted'>
							Nâng hiệu suất công việc với dịch vụ tự động &amp; tài nguyên bản quyền
						</span>
					</div>
					<div className='s88-mmo-eco-strip'>
						{ECOSYSTEM_CARDS.map((card) => (
							<button
								key={card.path}
								type='button'
								className={`s88-mmo-eco-card ${card.tone}`}
								onClick={() => navigate(card.path)}>
								<span className={`s88-ico-sq-40 ${card.tone} flex-shrink-0`}>
									<Icon icon={card.icon} />
								</span>
								<span className='min-w-0 text-start flex-grow-1'>
									<span className='s88-mmo-eco-title'>{card.title}</span>
									<span className='s88-mmo-eco-desc'>{card.desc}</span>
								</span>
								<Icon
									icon='ArrowForward'
									size='sm'
									className='s88-mmo-eco-arrow flex-shrink-0'
								/>
							</button>
						))}
					</div>
				</div>
			</Page>
		</PageWrapper>
	);
};

export default FreeToolsPage;
